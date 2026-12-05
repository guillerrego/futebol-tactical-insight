// Dados da API-Football para escanteios, cartões e placar do 1º tempo, com cache interno para poupar a cota:
// estatísticas de jogo encerrado ficam guardadas para sempre; a lista dos últimos jogos de cada time, 12 horas.
import type { Json } from "@/integrations/supabase/types";
import { emLotes } from "./fonte-futebol";
import { resumirEspeciais, type EspeciaisTime, type EstatJogoFut } from "./futebol-especiais";

const API = "https://v3.football.api-sports.io";
type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

async function api<T>(path: string): Promise<T | null> {
  const key = process.env["API_FOOTBALL_KEY"];
  if (!key) return null;
  const r = await fetch(`${API}/${path}`, { headers: { "x-apisports-key": key }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as { response?: T; errors?: unknown } | null;
  const erros = j?.errors && (Array.isArray(j.errors) ? j.errors.length : Object.keys(j.errors as object).length);
  return erros ? null : (j?.response ?? null);
}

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
  const jogos = (await emLotes(ids, 4, (id) => estatisticasJogoFut(admin, id))).filter((x): x is EstatJogoFut => !!x);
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
  const l = await ligaDoJogo(admin, fixture);
  if (!l) return { erro: "Não foi possível achar o campeonato deste jogo na fonte." };
  const doTime = async (timeId: number) => {
    const ids = await cache<number[]>(admin, `fut-camp:${timeId}:${l.liga}:${l.temporada}`, 12 * 3600_000, async () => {
      const r = await api<{ fixture?: { id?: number } }[]>(`fixtures?team=${timeId}&league=${l.liga}&season=${l.temporada}&status=FT-AET-PEN`);
      return r ? r.flatMap((f) => (f.fixture?.id ? [f.fixture.id] : [])) : null;
    });
    if (!ids?.length) return null;
    const jogos = (await emLotes(ids.filter((id) => id !== fixture), 5, (id) => estatisticasJogoFut(admin, id))).filter((x): x is EstatJogoFut => !!x);
    return resumoEscanteiosTime(timeId, jogos);
  };
  const [casa, fora] = await Promise.all([doTime(l.casaId), doTime(l.foraId)]);
  if (!casa || !fora) return { erro: "A fonte não tem estatísticas de escanteios deste campeonato (ou os times ainda não jogaram)." };
  return { campeonato: l.ligaNome, casa: { nome: l.casa, ...casa }, fora: { nome: l.fora, ...fora }, previsao: previsaoEscanteios(casa, fora) };
}
