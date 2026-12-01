import { ler, desfalquesDoTime, totaisFinaisNBA, type LesoesESPN } from "./nba.server";
import { partidasConcluidasNBA, type EventoESPN } from "./nba-historico";
import { emLotes } from "./fonte-futebol";
import type { Json } from "@/integrations/supabase/types";
import {
  compactarBoxscoreNBA, jogadoresDoTime, mercadosJogadoresNBA, MIN_JOGOS_JOGADOR_NBA,
  chavePalpiteJogadorNBA, conferirPalpiteJogadorNBA, palpitesJogadoresNBA,
  type BoxscoreCompactoNBA, type MercadoJogadorNBA, type PalpiteJogadorNBA, type PalpiteJogadorNBAConferido,
} from "./nba-jogadores";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const CHAVE = (id: string) => `nba-box:${id}`;

// Boxscores de jogos encerrados não mudam: ficam no cache interno do banco para sempre
// e numa cópia pequena em memória. O JSON completo da ESPN (~370 KB) nunca fica em memória.
const memoria = new Map<string, BoxscoreCompactoNBA>();
function lembrar(b: BoxscoreCompactoNBA) {
  if (memoria.size >= 3000) {
    const primeira = memoria.keys().next().value;
    if (primeira !== undefined) memoria.delete(primeira);
  }
  memoria.set(b.id, b);
}

async function boxscores(partidas: { id: string; hora: string }[]): Promise<BoxscoreCompactoNBA[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const faltam = partidas.filter((p) => !memoria.has(p.id));
  for (let i = 0; i < faltam.length; i += 100) {
    const { data } = await supabaseAdmin.from("analises_futebol_cache").select("resposta")
      .in("chave", faltam.slice(i, i + 100).map((p) => CHAVE(p.id)));
    for (const r of data ?? []) lembrar(r.resposta as unknown as BoxscoreCompactoNBA);
  }
  const buscar = partidas.filter((p) => !memoria.has(p.id));
  const novos = (await emLotes(buscar, 6, async (p) => {
    try {
      const r = await fetch(`${ESPN}/summary?event=${p.id}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CraqueIA/1.0)", Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) return null;
      const b = compactarBoxscoreNBA(await r.json(), p.id, p.hora);
      return Object.keys(b.times).length ? b : null;
    } catch { return null; }
  })).filter((b): b is BoxscoreCompactoNBA => b !== null);
  for (const b of novos) lembrar(b);
  if (novos.length) {
    await supabaseAdmin.from("analises_futebol_cache").upsert(
      novos.map((b) => ({ chave: CHAVE(b.id), resposta: b as unknown as Json, atualizado_em: new Date().toISOString() })),
      { onConflict: "chave", ignoreDuplicates: true },
    ).then(({ error }) => { if (error) console.error("Boxscores NBA", error.message); });
  }
  return partidas.flatMap((p) => memoria.get(p.id) ?? []);
}

/** Jogos encerrados do time na temporada atual (mais o fim da anterior, no começo da temporada). */
async function partidasDaTemporada(timeId: string, inicio: string) {
  const d = new Date(inicio), ano = d.getUTCFullYear() + (d.getUTCMonth() >= 8 ? 1 : 0);
  const eventos: EventoESPN[] = [];
  for (const temporada of [ano, ano - 1]) {
    const listas = await Promise.all([2, 3].map((tipo) =>
      ler<{ events?: EventoESPN[] }>(`teams/${timeId}/schedule?season=${temporada}&seasontype=${tipo}`, 30 * 60_000).catch(() => ({ events: [] }))));
    for (const l of listas) eventos.push(...(l.events ?? []));
    const jogos = partidasConcluidasNBA(eventos, timeId, inicio);
    if (temporada !== ano) return jogos.slice(0, 20);
    if (jogos.length >= MIN_JOGOS_JOGADOR_NBA + 2) return jogos;
  }
  return [];
}

export type ResultadoJogadoresNBA = { mercados: MercadoJogadorNBA[]; jogos: { casa: number; fora: number }; geradoEm: string } | { erro: string };
const resultados = new Map<string, { expira: number; valor: Promise<ResultadoJogadoresNBA> }>();

export function mercadosJogadoresDoJogo(e: { eventoId: string; hora: string; casaId: string; casa: string; foraId: string; fora: string }): Promise<ResultadoJogadoresNBA> {
  const salvo = resultados.get(e.eventoId);
  if (salvo && salvo.expira > Date.now()) return salvo.valor;
  const valor = (async (): Promise<ResultadoJogadoresNBA> => {
    const [pc, pf, lesoes] = await Promise.all([
      partidasDaTemporada(e.casaId, e.hora), partidasDaTemporada(e.foraId, e.hora),
      ler<LesoesESPN>("injuries", 10 * 60_000).catch(() => null),
    ]);
    if (!pc.length || !pf.length) return { erro: "Não foi possível ler a temporada dos times na ESPN." };
    const unicas = [...new Map([...pc, ...pf].map((p) => [p.id, { id: p.id, hora: p.hora }])).values()];
    const box = await boxscores(unicas);
    const doTime = (ids: string[]) => box.filter((b) => ids.includes(b.id));
    const jogadores = [
      ...jogadoresDoTime(doTime(pc.map((p) => p.id)), e.casaId, e.casa),
      ...jogadoresDoTime(doTime(pf.map((p) => p.id)), e.foraId, e.fora),
    ];
    // Boletim de lesões só vale para jogos das próximas 48 horas.
    const atual = Date.parse(e.hora) > Date.now() && Date.parse(e.hora) < Date.now() + 48 * 3600_000;
    const desfalques = lesoes && atual ? [...desfalquesDoTime(lesoes, e.casaId), ...desfalquesDoTime(lesoes, e.foraId)] : [];
    const ultimos = { [e.casaId]: pc.slice(0, 5).map((p) => p.id), [e.foraId]: pf.slice(0, 5).map((p) => p.id) };
    const mercados = mercadosJogadoresNBA(jogadores, desfalques, ultimos);
    await guardarPalpites(mercados, e);
    return { mercados, jogos: { casa: pc.length, fora: pf.length }, geradoEm: new Date().toISOString() };
  })().catch((): ResultadoJogadoresNBA => ({ erro: "Não foi possível calcular os mercados dos jogadores agora." }));
  if (resultados.size >= 200) {
    const primeira = resultados.keys().next().value;
    if (primeira !== undefined) resultados.delete(primeira);
  }
  resultados.set(e.eventoId, { expira: Date.now() + 15 * 60_000, valor });
  void valor.then((r) => { if ("erro" in r) resultados.delete(e.eventoId); });
  return valor;
}

/** Guarda cada palpite uma vez só (o primeiro cálculo antes do início vale), calculado aqui no servidor. */
async function guardarPalpites(mercados: MercadoJogadorNBA[], e: { eventoId: string; hora: string; casa: string; fora: string }) {
  if (!mercados.length || !(Date.parse(e.hora) > Date.now())) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const palpites = palpitesJogadoresNBA(mercados, { id: e.eventoId, hora: e.hora, casa: e.casa, fora: e.fora });
  const { error } = await supabaseAdmin.from("analises_futebol_cache").upsert(
    palpites.map((p) => ({ chave: chavePalpiteJogadorNBA(p), resposta: p as unknown as Json, atualizado_em: new Date().toISOString() })),
    { onConflict: "chave", ignoreDuplicates: true },
  );
  if (error) console.error("Palpites de jogadores NBA", error.message);
}

/** Histórico público dos palpites de jogadores, conferido com o boxscore final da ESPN. */
export async function historicoJogadoresNBA(): Promise<PalpiteJogadorNBAConferido[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const lista: PalpiteJogadorNBA[] = [];
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "nba-jogador:%").order("chave").range(inicio, inicio + 999);
    if (error) throw new Error("Não foi possível carregar o histórico dos jogadores.");
    lista.push(...(data ?? []).map((r) => r.resposta as unknown as PalpiteJogadorNBA));
    if (!data || data.length < 1000) break;
  }
  // Só jogos encerrados no placar da ESPN: boxscore de jogo em andamento nunca é guardado.
  const datas = [...new Set(lista.filter((p) => Date.parse(p.hora) < Date.now()).map((p) => p.data))];
  const encerrados = new Set<string>();
  for (const d of datas) for (const id of Object.keys(await totaisFinaisNBA(d).catch(() => ({})))) encerrados.add(id);
  const jogos = [...new Map(lista.filter((p) => encerrados.has(p.id)).map((p) => [p.id, { id: p.id, hora: p.hora }])).values()];
  const box = new Map((await boxscores(jogos)).map((b) => [b.id, b]));
  return lista.map((p) => {
    const b = box.get(p.id);
    return b ? conferirPalpiteJogadorNBA(p, b) : p;
  }).sort((a, b) => b.hora.localeCompare(a.hora) || b.prob - a.prob);
}
