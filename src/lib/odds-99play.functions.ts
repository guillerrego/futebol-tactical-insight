import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { lerEvento99, oddsDoJogo, oddsDoJogoPontuado, type Evento99, type Odd99 } from "./odds-99play";

const PRAZO_MS = 10 * 60 * 1000;
const API = "https://sports.multiplas.dev/api/v2";
type Basico = { id: number; casa: string; fora: string };

async function json<T>(url: string): Promise<T | null> {
  let r = await fetch(url, { headers: { Accept: "application/json" } });
  if (r.status === 503) { await new Promise((ok) => setTimeout(ok, 800)); r = await fetch(url, { headers: { Accept: "application/json" } }); }
  if (!r.ok) { console.error(`99play [${r.status}] ${url}: ${await r.text()}`); return null; }
  return (await r.json()) as T;
}

export const buscarOdds99 = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ jogos: z.array(z.object({ casa: z.string().max(80), fora: z.string().max(80), fixture: z.number().int().positive().optional() })).max(150), forcar: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    const r = await carregarOdds99(data);
    if ("odds" in r) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { autorizarFechamentos } = await import("./seguranca-esportes.server");
      const { data: jogos } = await supabaseAdmin.from("previsoes").select("fixture_id, casa, fora").in("fixture_id", data.jogos.flatMap((j) => j.fixture ? [j.fixture] : []));
      await autorizarFechamentos(context.userId, (jogos ?? []).filter((j) => oddsDoJogo(r.odds, j.casa, j.fora)).map((j) => `fecha99:${j.fixture_id}`));
    }
    return r;
  });

/** Odds da 99play dos jogos de futebol pedidos (também usado pelos "4 do dia" no servidor). */
export async function carregarOdds99(data: { jogos: { casa: string; fora: string; fixture?: number | undefined }[]; forcar?: boolean | undefined }): Promise<{ odds: Odd99[]; lidoEm: string } | { erro: string }> {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ler = async <T,>(chave: string, criar: () => Promise<T | null>, prazo = PRAZO_MS): Promise<T | null> => {
      const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", chave).maybeSingle();
      if (c && Date.now() - Date.parse(c.atualizado_em) < prazo) return c.resposta as unknown as T;
      const novo = await criar();
      if (novo === null) return c ? (c.resposta as unknown as T) : null;
      await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: novo as unknown as Json, atualizado_em: new Date().toISOString() });
      return novo;
    };
    const basicos = await ler<Basico[]>("odds-99play-lista", async () => {
      const camps = await json<{ data: { id: number }[] }>(`${API}/menu/championships?sportId=66`);
      if (!camps) return null;
      // Poucas requisições por vez: rajadas fazem a 99play responder 503.
      const listas: Basico[][] = [];
      const fila = [...camps.data];
      await Promise.all(Array.from({ length: 4 }, async () => { for (let c = fila.shift(); c; c = fila.shift()) listas.push(await (async () => {
        const out: Basico[] = [];
        for (let page = 1; page <= 5; page++) {
          const r = await json<{ data: { events: Evento99[]; hasMore?: boolean } }>(`${API}/events?championshipId=${c.id}&page=${page}&pageSize=20&sportId=66`);
          for (const e of r?.data.events ?? []) if (e.competitors?.[0] && e.competitors[1]) out.push({ id: e.id, casa: e.competitors[0].name, fora: e.competitors[1].name });
          if (!r?.data.hasMore) break;
        }
        return out;
      })()); }));
      return listas.flat();
    });
    if (!basicos) return { erro: "Não foi possível ler a 99play agora." };
    // Os dois jeitos de casar o jogo (o padrão e o por pontuação das "Odds acima de 2"): lê os eventos de ambos.
    const ids = [...new Set(data.jogos.flatMap((j) => [oddsDoJogo(basicos, j.casa, j.fora)?.id, oddsDoJogoPontuado(basicos, j.casa, j.fora)?.id]).filter((x): x is number => !!x))];
    const odds: Odd99[] = [];
    const fila = [...ids];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let id = fila.shift(); id; id = fila.shift()) {
        const o = await ler<Odd99>(`odds-99play-ev5:${id}`, async () => {
          const r = await json<{ data: { event?: Evento99 } & Partial<Evento99> }>(`${API}/events/${id}`);
          const e = r?.data.event ?? (r?.data as Evento99 | undefined);
          return e ? lerEvento99(e) : null;
        }, data.forcar ? 60 * 1000 : PRAZO_MS); // manual: no máximo 1 leitura por minuto
        // Também completa respostas antigas do cache, gravadas antes de o link existir.
        if (o) odds.push({ ...o, eventoId: id });
      }
    }));
    await guardarFechamento99(supabaseAdmin, data.jogos, odds).catch((e) => console.error("Fechamento 99play", e));
    return { odds, lidoEm: new Date().toISOString() };
}

/**
 * Odd de fechamento (CLV): guarda as odds lidas de cada jogo enquanto ele não começou (`fecha99:{fixture}`),
 * sobrescrevendo a cada leitura; a última antes do início fica como fechamento. O horário vem de `previsoes`.
 */
async function guardarFechamento99(
  admin: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"],
  jogos: { casa: string; fora: string; fixture?: number | undefined }[], odds: Odd99[],
) {
  const comId = jogos.filter((j): j is typeof j & { fixture: number } => typeof j.fixture === "number");
  if (!comId.length || !odds.length) return;
  const { data: prev } = await admin.from("previsoes").select("fixture_id, hora, casa, fora").in("fixture_id", comId.map((j) => j.fixture));
  const previsoes = new Map((prev ?? []).map((p) => [p.fixture_id, p]));
  const agora = new Date().toISOString();
  const linhas = comId.flatMap((j) => {
    const p = previsoes.get(j.fixture);
    const h = p?.hora;
    const o = p ? oddsDoJogo(odds, p.casa, p.fora) : null;
    if (!h || !o || Date.parse(h) <= Date.now()) return [];
    return [{ chave: `fecha99:${j.fixture}`, resposta: { casa: p!.casa, fora: p!.fora, hora: h, odds: o, lidoEm: agora } as unknown as Json, atualizado_em: agora }];
  });
  if (linhas.length) await admin.from("analises_futebol_cache").upsert(linhas);
}
