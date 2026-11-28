import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { lerEvento99, oddsDoJogo, type Evento99, type Odd99 } from "./odds-99play";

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
  .inputValidator(z.object({ jogos: z.array(z.object({ casa: z.string().max(80), fora: z.string().max(80) })).max(150), forcar: z.boolean().optional() }))
  .handler(async ({ data }): Promise<{ odds: Odd99[]; lidoEm: string } | { erro: string }> => {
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
    const ids = [...new Set(data.jogos.map((j) => oddsDoJogo(basicos, j.casa, j.fora)?.id).filter((x): x is number => !!x))];
    const odds: Odd99[] = [];
    const fila = [...ids];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let id = fila.shift(); id; id = fila.shift()) {
        const o = await ler<Odd99>(`odds-99play-ev:${id}`, async () => {
          const r = await json<{ data: { event?: Evento99 } & Partial<Evento99> }>(`${API}/events/${id}`);
          const e = r?.data.event ?? (r?.data as Evento99 | undefined);
          return e ? lerEvento99(e) : null;
        }, data.forcar ? 60 * 1000 : PRAZO_MS); // manual: no máximo 1 leitura por minuto
        // Também completa respostas antigas do cache, gravadas antes de o link existir.
        if (o) odds.push({ ...o, eventoId: id });
      }
    }));
    return { odds, lidoEm: new Date().toISOString() };
  });
