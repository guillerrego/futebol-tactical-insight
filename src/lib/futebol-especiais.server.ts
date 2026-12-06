// Dados da API-Football para escanteios, cartões e placar do 1º tempo, com cache interno para poupar a cota:
// estatísticas de jogo encerrado ficam guardadas para sempre; a lista dos últimos jogos de cada time, 12 horas.
import type { Json } from "@/integrations/supabase/types";
import { emLotes, ErroFonte, mensagemErroFonte } from "./fonte-futebol";
import { resumirEspeciais, type EspeciaisTime, type EstatJogoFut } from "./futebol-especiais";

const API = "https://v3.football.api-sports.io";
type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

/**
 * Consulta a API-Football. Falhas viram ErroFonte com o motivo (limite diário/por minuto, chave, plano sem acesso,
 * fora do ar); o limite por minuto ganha uma segunda tentativa depois de 2 segundos.
 */
export async function api<T>(path: string, tentativa = 0): Promise<T | null> {
  const key = process.env["API_FOOTBALL_KEY"];
  if (!key) throw new ErroFonte("A chave da API-Football (API_FOOTBALL_KEY) não está configurada.");
  const r = await fetch(`${API}/${path}`, { headers: { "x-apisports-key": key }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r) throw new ErroFonte("Não foi possível falar com a API-Football (sem resposta).");
  const j = (await r.json().catch(() => null)) as { response?: T; errors?: unknown } | null;
  let msg = mensagemErroFonte(r.status, j?.errors);
  if (msg?.includes("por minuto") && tentativa === 0) {
    await new Promise((ok) => setTimeout(ok, 2000));
    return api<T>(path, 1);
  }
  if (msg) {
    const detalhe = j?.errors && typeof j.errors === "object" ? Object.values(j.errors as Record<string, unknown>).map(String).join("; ") : "";
    if (msg.startsWith("A API-Football devolveu um erro") && detalhe) msg = `A API-Football recusou a consulta: ${detalhe}`;
    throw new ErroFonte(msg, msg.includes("por minuto"));
  }
  return j?.response ?? null;
}
const motivo = (e: unknown) => (e instanceof ErroFonte ? e.message : "Falha ao consultar a API-Football.");

async function cache<T>(admin: Admin, chave: string, prazoMs: number, criar: () => Promise<T | null>): Promise<T | null> {
  const { data: c } = await admin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", chave).maybeSingle();
  if (c && (prazoMs === Infinity || Date.now() - Date.parse(c.atualizado_em) < prazoMs)) return c.resposta as unknown as T;
  const novo = await criar();
  if (novo === null) return c ? (c.resposta as unknown as T) : null;
  await admin.from("analises_futebol_cache").upsert({ chave, resposta: novo as unknown as Json, atualizado_em: new Date().toISOString() });
  return novo;
}

type StatsApi = { team?: { id?: number }; statistics?: { type?: string; value?: number | string | null }[] }[];
const valor = (s: StatsApi[number], tipo: string) => Number.parseFloat(String(s.statistics?.find((x) => x.type === tipo)?.value ?? 0)) || 0;

/** Escanteios e cartões (amarelos + vermelhos) de um jogo encerrado, por time. Guardado para sempre. */
export function estatisticasJogoFut(admin: Admin, fixture: number): Promise<EstatJogoFut | null> {
  return cache<EstatJogoFut>(admin, `fut-stats2:${fixture}`, Infinity, async () => {
    const r = await api<StatsApi>(`fixtures/statistics?fixture=${fixture}`);
    if (!r || r.length < 2) return null;
    const out: EstatJogoFut = {};
    for (const s of r) if (s.team?.id) {
      const chutes = valor(s, "Total Shots"), posse = valor(s, "Ball Possession");
      out[String(s.team.id)] = { esc: valor(s, "Corner Kicks"), cart: valor(s, "Yellow Cards") + valor(s, "Red Cards"),
        ...(chutes ? { chutes, bloq: valor(s, "Blocked Shots") } : {}), ...(posse ? { posse } : {}) };
    }
    return Object.keys(out).length === 2 ? out : null;
  });
}

/** Médias de escanteios e cartões dos últimos 8 jogos encerrados do time. */
export async function especiaisDoTime(admin: Admin, timeId: number): Promise<EspeciaisTime | null> {
  const ids = await cache<number[]>(admin, `fut-ult8:${timeId}`, 12 * 3600_000, async () => {
    const r = await api<{ fixture?: { id?: number; status?: { short?: string } } }[]>(`fixtures?team=${timeId}&last=8`);
    return r ? r.filter((f) => ["FT", "AET", "PEN"].includes(f.fixture?.status?.short ?? "")).flatMap((f) => (f.fixture?.id ? [f.fixture.id] : [])) : null;
  });
  if (!ids?.length) return null;
  const jogos = (await emLotes(ids, 3, (id) => estatisticasJogoFut(admin, id).catch(() => null))).filter((x): x is EstatJogoFut => !!x);
  return resumirEspeciais(timeId, jogos);
}

/** Placar do 1º tempo de um jogo encerrado (guardado para sempre). */
export function placarPrimeiroTempo(admin: Admin, fixture: number): Promise<{ gc: number; gf: number } | null> {
  return cache<{ gc: number; gf: number }>(admin, `fut-1t:${fixture}`, Infinity, async () => {
    const r = await api<{ fixture?: { status?: { short?: string } }; score?: { halftime?: { home?: number | null; away?: number | null } } }[]>(`fixtures?id=${fixture}`);
    const f = r?.[0], h = f?.score?.halftime;
    if (!["FT", "AET", "PEN"].includes(f?.fixture?.status?.short ?? "") || typeof h?.home !== "number" || typeof h?.away !== "number") return null;
    return { gc: h.home, gf: h.away };
  });
}

/** Liga e temporada de um jogo (guardado para sempre). */
function ligaDoJogo(admin: Admin, fixture: number) {
  return cache<{ liga: number; temporada: number; casaId: number; foraId: number; casa: string; fora: string; ligaNome: string }>(admin, `fut-liga:${fixture}`, Infinity, async () => {
    const r = await api<{ league?: { id?: number; season?: number; name?: string }; teams?: { home?: { id?: number; name?: string }; away?: { id?: number; name?: string } } }[]>(`fixtures?id=${fixture}`);
    const f = r?.[0];
    if (!f?.league?.id || !f.league.season || !f.teams?.home?.id || !f.teams.away?.id) return null;
    return { liga: f.league.id, temporada: f.league.season, casaId: f.teams.home.id, foraId: f.teams.away.id, casa: f.teams.home.name ?? "", fora: f.teams.away.name ?? "", ligaNome: f.league.name ?? "" };
  });
}

/**
 * Escanteios dos dois times em todos os jogos encerrados no campeonato do jogo (lista de jogos do time no
 * campeonato com cache de 12 horas; estatísticas de cada jogo guardadas para sempre).
 */
export async function escanteiosNoCampeonato(admin: Admin, fixture: number) {
  const { resumoEscanteiosTime, previsaoEscanteios } = await import("./futebol-especiais");
  const erros: string[] = [];
  const l = await ligaDoJogo(admin, fixture).catch((e) => { erros.push(motivo(e)); return null; });
  if (!l) return { erro: erros[0] ?? "Não foi possível achar o campeonato deste jogo na fonte." };
  const diag = { jogos: 0, comEstatisticas: 0 };
  const doTime = async (timeId: number) => {
    const ids = await cache<number[]>(admin, `fut-camp:${timeId}:${l.liga}:${l.temporada}`, 12 * 3600_000, async () => {
      const r = await api<{ fixture?: { id?: number } }[]>(`fixtures?team=${timeId}&league=${l.liga}&season=${l.temporada}&status=FT-AET-PEN`);
      return r ? r.flatMap((f) => (f.fixture?.id ? [f.fixture.id] : [])) : null;
    }).catch((e) => { erros.push(motivo(e)); return null; });
    if (!ids?.length) return null;
    const alvo = ids.filter((id) => id !== fixture);
    const jogos = (await emLotes(alvo, 3, (id) => estatisticasJogoFut(admin, id).catch((e) => { erros.push(motivo(e)); return null; }))).filter((x): x is EstatJogoFut => !!x);
    diag.jogos += alvo.length;
    diag.comEstatisticas += jogos.length;
    return resumoEscanteiosTime(timeId, jogos);
  };
  const [casa, fora] = await Promise.all([doTime(l.casaId), doTime(l.foraId)]);
  if (!casa || !fora) return { erro: erros[0] ?? (diag.jogos ? `A fonte não tem estatísticas de escanteios deste campeonato (${diag.jogos} jogos encontrados, nenhum com estatísticas).` : "Os times ainda não têm jogos encerrados neste campeonato.") };
  const faltaram = diag.jogos - diag.comEstatisticas;
  const aviso = faltaram > 0 ? `${faltaram} de ${diag.jogos} jogos ficaram de fora${erros[0] ? ` (${erros[0]})` : " (sem estatísticas na fonte)"}. Toque em Atualizar mais tarde para completar.` : undefined;
  return { campeonato: l.ligaNome, temporada: l.temporada, diag, ...(aviso ? { aviso } : {}), casa: { nome: l.casa, ...casa }, fora: { nome: l.fora, ...fora }, previsao: previsaoEscanteios(casa, fora) };
}

type TabelaApi = { league?: { standings?: { rank?: number; team?: { id?: number; name?: string }; points?: number; all?: { played?: number }; description?: string | null }[][] } }[];

/** Classificação de uma liga (grupos), com cache de 6 horas: 1 consulta por liga. */
export function tabelaDaLiga(admin: Admin, liga: number, temporada: number) {
  return cache<import("./must-win").LinhaTabela[][]>(admin, `fut-tabela:${liga}:${temporada}`, 6 * 3600_000, async () => {
    const r = await api<TabelaApi>(`standings?league=${liga}&season=${temporada}`);
    const grupos = r?.[0]?.league?.standings;
    if (!grupos?.length) return [];
    return grupos.map((g) => g.flatMap((x) => (x.team?.id && x.rank ? [{ timeId: x.team.id, time: x.team.name ?? "", pos: x.rank, pts: x.points ?? 0, jogos: x.all?.played ?? 0, desc: x.description ?? null }] : [])));
  });
}
