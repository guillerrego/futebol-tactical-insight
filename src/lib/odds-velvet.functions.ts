import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { acharJogoVelvet, oddVelvet, type EventoVelvet } from "./odds-velvet";

/** Comparação de odds com a Velvet Spin (16/12/2026, pedido do usuário). Só leitura; caches em memória de 10 min. */
const API = "https://velvetspin.fun/sports-native-api-apuesterapido4/api/v2";
const PRAZO = 10 * 60 * 1000;
const CABECALHOS = { Accept: "application/json", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" };

async function ler<T>(caminho: string): Promise<T | null> {
  try {
    let r = await fetch(`${API}${caminho}`, { headers: CABECALHOS, signal: AbortSignal.timeout(12_000) });
    // A Velvet devolve 503 de vez em quando (16/12/2026); duas novas tentativas com pausa curta.
    for (let k = 0; k < 2 && (r.status === 503 || r.status === 502 || r.status === 429); k++) {
      await new Promise((ok) => setTimeout(ok, 700 * (k + 1)));
      r = await fetch(`${API}${caminho}`, { headers: CABECALHOS, signal: AbortSignal.timeout(12_000) });
    }
    if (!r.ok) { console.error(`velvet [${r.status}] ${caminho}`); return null; }
    return ((await r.json()) as { data: T }).data;
  } catch (e) { console.error(`velvet ${caminho}: ${String(e)}`); return null; }
}

const listas = new Map<string, { em: number; eventos: EventoVelvet[] }>();
async function listaVelvet(esporte: "futebol" | "nba"): Promise<EventoVelvet[]> {
  const c = listas.get(esporte);
  if (c && Date.now() - c.em < PRAZO) return c.eventos;
  const filtro = esporte === "nba" ? "championshipId=2980" : "sportId=66";
  const eventos: EventoVelvet[] = [];
  for (let p = 1; p <= 15; p++) {
    const d = await ler<{ events: EventoVelvet[]; hasMore: boolean }>(`/events?${filtro}&pageSize=30&page=${p}`);
    if (!d) { if (p === 1) return c?.eventos ?? []; break; }
    eventos.push(...(d.events ?? []));
    if (!d.hasMore) break;
  }
  listas.set(esporte, { em: Date.now(), eventos });
  return eventos;
}

const detalhes = new Map<number, { em: number; e: EventoVelvet | null }>();
async function detalheVelvet(id: number): Promise<EventoVelvet | null> {
  const c = detalhes.get(id);
  if (c && Date.now() - c.em < PRAZO) return c.e;
  const d = await ler<{ event: EventoVelvet }>(`/events/${id}`);
  const e = d?.event ?? null;
  if (!e) return c?.e ?? null; // falha não fica guardada: tenta de novo na próxima vez
  if (detalhes.size > 400) detalhes.clear();
  detalhes.set(id, { em: Date.now(), e });
  return e;
}

/** "Casa × Fora" (futebol) ou "Visitante @ Mandante" (NBA). */
export function timesDoJogo(jogo: string): { casa: string; fora: string } {
  if (jogo.includes(" @ ")) { const [fora = "", casa = ""] = jogo.split(" @ "); return { casa: casa.trim(), fora: fora.trim() }; }
  const [casa = "", fora = ""] = jogo.split(/ × | x | vs\.? /i); return { casa: casa.trim(), fora: fora.trim() };
}

export type ItemVelvet = { esporte: "futebol" | "nba"; jogo: string; hora?: string | undefined; mercado: string; fixture?: number | undefined };

/** Odd da Velvet para cada item (mesma ordem; null quando não achou o jogo ou o mercado). */
export async function oddsVelvetInterno(itens: ItemVelvet[]): Promise<(number | null)[]> {
  const precisa = new Set(itens.map((i) => i.esporte));
  const lista: Record<string, EventoVelvet[]> = {};
  for (const e of precisa) lista[e] = await listaVelvet(e);
  const jogos = itens.map((i) => {
    const { casa, fora } = timesDoJogo(i.jogo);
    if (i.hora && Date.parse(i.hora) < Date.now()) return null;
    const ev = acharJogoVelvet(lista[i.esporte] ?? [], casa, fora, i.hora);
    return ev ? { ev, casa, fora } : null;
  });
  const ids = [...new Set(jogos.flatMap((j) => (j ? [j.ev.id] : [])))];
  const det = new Map<number, EventoVelvet | null>();
  for (let k = 0; k < ids.length; k += 4) {
    const lote = ids.slice(k, k + 4);
    const r = await Promise.all(lote.map(detalheVelvet));
    lote.forEach((id, n) => det.set(id, r[n] ?? null));
  }
  return itens.map((i, n) => {
    const j = jogos[n];
    const e = j && det.get(j.ev.id);
    if (!j || !e) return null;
    return oddVelvet(e, i.esporte, j.casa, j.fora, i.mercado) ?? null;
  });
}

/** Odds reais de pernas de jogadores da NBA (chave = `${jogo}|${mercado}`, mercado "Nome · 25+ pontos"). Nunca lança. */
export async function oddsJogadoresVelvet(pernas: { jogo: string; hora: string; mercado: string }[]): Promise<Map<string, number>> {
  const mapa = new Map<string, number>();
  try {
    const unicas = [...new Map(pernas.map((p) => [`${p.jogo}|${p.mercado}`, p])).values()];
    const odds = await oddsVelvetInterno(unicas.map((p) => ({ esporte: "nba", jogo: p.jogo, hora: p.hora, mercado: p.mercado })));
    unicas.forEach((p, i) => { const o = odds[i]; if (o) mapa.set(`${p.jogo}|${p.mercado}`, o); });
  } catch (e) { console.error("velvet jogadores", String(e)); }
  return mapa;
}

export const oddsVelvet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ itens: z.array(z.object({ esporte: z.enum(["futebol", "nba"]), jogo: z.string().max(160), hora: z.string().max(40).optional(), mercado: z.string().max(160),
    fixture: z.number().int().positive().optional() })).max(80) }))
  // 27/12/2026: também a 1win (odds guardadas pela IA de futebol e NBA), para o selo mostrar a casa que paga mais.
  .handler(async ({ data }) => {
    const { odds1winInterno, links1win } = await import("./odds-1win.server");
    const [odds, odds1w, links] = await Promise.all([oddsVelvetInterno(data.itens), odds1winInterno(data.itens).catch(() => data.itens.map(() => null)),
      links1win(data.itens.flatMap((i) => (i.fixture ? [i.fixture] : []))).catch(() => ({}))]);
    return { odds, odds1w, links1w: links as Record<string, string> };
  });
