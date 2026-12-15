import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { mesmoTime } from "./odds-99play";
import { lerVencedorHandicap99, lerPontosTimes99, lerTotalNBA99, lerVariacoesTotalNBA99, type EventoNBA99, type TotalNBA99 } from "./odds-99play-nba";

const API = "https://sports.multiplas.dev/api/v2";
const NBA_99 = 2980; // campeonato NBA (basquete, sportId 67) na 99play
const PRAZO_MS = 10 * 60 * 1000;

export const buscarTotaisNBA99 = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await carregarTotaisNBA99();
    if ("totais" in r) {
      const { autorizarFechamentos, jogosNBAReconhecidos } = await import("./seguranca-esportes.server");
      const jogos = await jogosNBAReconhecidos();
      const ids = jogos.filter((j) => r.totais.some((t) => (mesmoTime(t.casa, j.casa) && mesmoTime(t.fora, j.fora)) || (mesmoTime(t.casa, j.fora) && mesmoTime(t.fora, j.casa))));
      await autorizarFechamentos(context.userId, ids.map((j) => `fecha99-nba:${j.eventoId}`));
    }
    return r;
  });

/** Linhas de total e de pontos por time da NBA na 99play, com cache interno de 10 minutos (só no servidor). */
export async function carregarTotaisNBA99(forcar = false): Promise<{ totais: TotalNBA99[]; lidoEm: string } | { erro: string }> {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const chave = "odds-99play-nba-totais-v5";
    const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", chave).maybeSingle();
    // `forcar` (tarefa da odd de fechamento): no máximo uma leitura por minuto.
    if (c && Date.now() - Date.parse(c.atualizado_em) < (forcar ? 60_000 : PRAZO_MS)) return { totais: c.resposta as unknown as TotalNBA99[], lidoEm: c.atualizado_em };
    const totais: TotalNBA99[] = [];
    const ids: IdNBA99[] = [];
    for (let page = 1; page <= 5; page++) {
      const r = await fetch(`${API}/events?championshipId=${NBA_99}&page=${page}&pageSize=20&sportId=67`, { headers: { Accept: "application/json" } });
      if (!r.ok) {
        console.error(`99play NBA [${r.status}]: ${await r.text()}`);
        if (c) return { totais: c.resposta as unknown as TotalNBA99[], lidoEm: c.atualizado_em };
        return { erro: "Não foi possível ler a 99play agora." };
      }
      const d = (await r.json()) as { data: { events: Parameters<typeof lerTotalNBA99>[0][]; hasMore?: boolean } };
      for (const e of d.data.events ?? []) {
        const t = lerTotalNBA99(e); if (t) totais.push(t);
        const [a, b] = (e as EventoNBA99).competitors ?? [];
        if (a?.name && b?.name) ids.push({ eventoId: (e as EventoNBA99).id, casa: a.name, fora: b.name, visto: new Date().toISOString() });
      }
      if (!d.data.hasMore) break;
    }
    // Team points markets only appear in each event's detail.
    await Promise.all(totais.map(async (t) => {
      try {
        const r = await fetch(`${API}/events/${t.eventoId}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
        if (!r.ok) return;
        const d = (await r.json()) as { data?: EventoNBA99 & { event?: EventoNBA99 } };
        const ev = d.data?.markets ? d.data : d.data?.event;
        if (ev) {
          t.times = lerPontosTimes99(ev);
          t.variacoes = lerVariacoesTotalNBA99(ev);
          const vh = lerVencedorHandicap99(ev);
          if (vh.vencedor) t.vencedor = vh.vencedor;
          if (vh.handicaps.length) t.handicaps = vh.handicaps;
        }
      } catch { /* sem linhas por time */ }
    }));
    const agora = new Date().toISOString();
    await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: totais as unknown as Json, atualizado_em: agora });
    await guardarFechamentoNBA(totais, agora).catch((e) => console.error("Fechamento 99play NBA", e));
    await guardarIdsNBA99(ids).catch((e) => console.error("Ids 99play NBA", e));
    return { totais, lidoEm: agora };
}

/** Id de cada jogo da NBA na 99play pelos nomes dos times, guardado mesmo depois que o jogo some das listas (botões "99play ↗"). */
export type IdNBA99 = { eventoId: number; casa: string; fora: string; visto: string };
async function guardarIdsNBA99(novos: IdNBA99[]) {
  if (!novos.length) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const chave = "nba99-ids";
  const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", chave).maybeSingle();
  const antes = (c?.resposta as unknown as IdNBA99[] | null) ?? [];
  const porId = new Map([...antes, ...novos].map((x) => [x.eventoId, x]));
  const lista = [...porId.values()].sort((a, b) => b.visto.localeCompare(a.visto)).slice(0, 400);
  await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: lista as unknown as Json, atualizado_em: new Date().toISOString() });
}

/** Ids guardados dos jogos da NBA na 99play (mais recentes primeiro). */
export async function idsNBA99(): Promise<IdNBA99[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", "nba99-ids").maybeSingle();
  return (c?.resposta as unknown as IdNBA99[] | null) ?? [];
}

/**
 * Odd de fechamento (CLV) da NBA: para cada jogo do placar da ESPN (hoje e amanhã, horário de Brasília) que
 * ainda não começou, guarda as linhas lidas da 99play (`fecha99-nba:{espnId}`); a última antes do início vale.
 */
async function guardarFechamentoNBA(totais: TotalNBA99[], agora: string) {
  const { placarNBA } = await import("./nba-jogadores.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hoje = Date.now() - 3 * 3600_000;
  const datas = [0, 1].map((d) => new Date(hoje + d * 86_400_000).toISOString().slice(0, 10));
  const jogos = (await Promise.all(datas.map((d) => placarNBA(d).catch(() => [])))).flat();
  const linhas = jogos.flatMap((j) => {
    if (j.iniciado || !(Date.parse(j.hora) > Date.now())) return [];
    const t = totais.find((o) => (mesmoTime(o.casa, j.casa) && mesmoTime(o.fora, j.fora)) || (mesmoTime(o.casa, j.fora) && mesmoTime(o.fora, j.casa)));
    return t ? [{ chave: `fecha99-nba:${j.eventoId}`, resposta: { total: t, hora: j.hora, lidoEm: agora } as unknown as Json, atualizado_em: agora }] : [];
  });
  if (linhas.length) await supabaseAdmin.from("analises_futebol_cache").upsert(linhas);
}

/**
 * Linhas da 99play de UM jogo, lidas na hora (para a análise ao vivo): total principal e alternativas e pontos de
 * cada time. Cache de 4 segundos por jogo, só no servidor. Se a 99play não devolver o jogo ao vivo, vem erro.
 */
const aoVivo99 = new Map<number, { expira: number; valor: Promise<TotalNBA99 | null> }>();
export const linhasAoVivoNBA99 = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => {
    const x = d as { eventoId?: unknown };
    if (typeof x?.eventoId !== "number" || !Number.isInteger(x.eventoId) || x.eventoId <= 0) throw new Error("Jogo inválido.");
    return { eventoId: x.eventoId };
  })
  .handler(async ({ data }): Promise<{ total: TotalNBA99; lidoEm: string } | { erro: string }> => {
    const { jogosNBAReconhecidos } = await import("./seguranca-esportes.server");
    const jogos = await jogosNBAReconhecidos();
    const lista = await carregarTotaisNBA99();
    const selecionado = "totais" in lista ? lista.totais.find((t) => t.eventoId === data.eventoId && jogos.some((j) =>
      (mesmoTime(t.casa, j.casa) && mesmoTime(t.fora, j.fora)) || (mesmoTime(t.casa, j.fora) && mesmoTime(t.fora, j.casa)))) : null;
    if (!selecionado) return { erro: "Jogo fora da programação NBA da 99play." };
    const c = aoVivo99.get(selecionado.eventoId);
    let valor = c && c.expira > Date.now() ? c.valor : null;
    if (!valor) {
      valor = (async () => {
        try {
          const r = await fetch(`${API}/events/${selecionado.eventoId}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
          if (!r.ok) return null;
          const d = (await r.json()) as { data?: EventoNBA99 & { event?: EventoNBA99 } };
          const ev = d.data?.markets ? d.data : d.data?.event;
          if (!ev) return null;
          const variacoes = lerVariacoesTotalNBA99(ev);
          const principal = lerTotalNBA99(ev);
          const meio = variacoes.slice().sort((a, b) => Math.abs(a.mais - a.menos) - Math.abs(b.mais - b.menos))[0];
          const casa = ev.competitors?.[0]?.name, fora = ev.competitors?.[1]?.name;
          if (!casa || !fora || (!principal && !meio)) return null;
          const base = principal ?? { eventoId: data.eventoId, casa, fora, linha: meio!.linha, mais: meio!.mais, menos: meio!.menos };
          return { ...base, variacoes, times: lerPontosTimes99(ev) };
        } catch { return null; }
      })();
      if (aoVivo99.size >= 50) { const k = aoVivo99.keys().next().value; if (k !== undefined) aoVivo99.delete(k); }
      aoVivo99.set(data.eventoId, { expira: Date.now() + 4_000, valor });
    }
    const t = await valor;
    if (!t) { aoVivo99.delete(data.eventoId); return { erro: "A 99play não mostrou linhas ao vivo deste jogo agora (mercado fechado ou jogo fora da lista)." }; }
    return { total: t, lidoEm: new Date().toISOString() };
  });
