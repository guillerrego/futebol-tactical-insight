import { historicoNBA, partidasConcluidasNBA, ultimos15NBA, type DesfalqueNBA, type EventoESPN, type PartidaRecenteNBA } from "./nba-historico";
import type { ConfrontoNBA, JogoNBA, TimeNBA } from "./nba";

const BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
// Cache por isolate só com valores JÁ LIDOS (29/12/2026): guardar a promessa em andamento quebrava no Cloudflare
// ("This promise was created by a request that has since ended") quando dois pedidos se cruzavam. A ESPN às vezes
// recusa o pedido vindo da Cloudflare: tenta de novo até 2 vezes e, se ainda falhar, usa o último valor bom (até 6 h).
const cache = new Map<string, { expira: number; guardado: number; valor: unknown }>();
const VELHO_MS = 6 * 3600_000;
let ativos = 0;
const fila: (() => void)[] = [];
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function ler<T>(caminho: string, ttl: number): Promise<T> {
  const antigo = cache.get(caminho);
  if (antigo && antigo.expira > Date.now()) return antigo.valor as T;
  if (ativos >= 6) await new Promise<void>((resolve) => fila.push(resolve));
  else ativos++;
  try {
    let ultimo = "";
    for (let t = 0; t < 3; t++) {
      if (t) await espera(600 * t);
      try {
        const r = await fetch(`${BASE}/${caminho}`, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
        if (!r.ok) { ultimo = `HTTP ${r.status}`; if (r.status === 404) break; continue; }
        const valor = await r.json() as T;
        if (cache.size >= 400) { const primeira = cache.keys().next().value; if (primeira !== undefined) cache.delete(primeira); }
        cache.set(caminho, { expira: Date.now() + ttl, guardado: Date.now(), valor });
        return valor;
      } catch (e) { ultimo = e instanceof Error ? e.message : String(e); }
    }
    if (antigo && Date.now() - antigo.guardado < VELHO_MS) return antigo.valor as T;
    throw new Error(`Dados da ESPN indisponíveis (${ultimo}).`);
  } finally {
    const proximo = fila.shift();
    if (proximo) proximo(); else ativos--;
  }
}

export type LesoesESPN = { injuries?: { id: string; injuries?: { status?: string; date?: string; shortComment?: string; athlete?: { id?: string; uid?: string; displayName?: string; links?: { href: string }[] }; details?: { type?: string; fantasyStatus?: { abbreviation?: string } } }[] }[] };
export function desfalquesDoTime(j: LesoesESPN, id: string): DesfalqueNBA[] {
  return (j.injuries?.find((t) => t.id === id)?.injuries ?? []).map((i) => {
    const aid = i.athlete?.id ?? i.athlete?.links?.map((l) => l.href.match(/\/_\/id\/(\d+)/)?.[1]).find(Boolean) ?? "";
    const estado = (i.status ?? "").toLowerCase();
    const confirmado = ["out", "suspension", "suspended"].includes(estado) && i.details?.fantasyStatus?.abbreviation !== "GTD";
    return { id: aid, nome: i.athlete?.displayName ?? "Jogador", status: confirmado ? "Fora" : "Dúvida", confirmado: confirmado && Boolean(aid), detalhe: i.details?.type ?? "", data: i.date ?? "" };
  });
}

async function partidas(id: string, inicio: string): Promise<PartidaRecenteNBA[]> {
  const d = new Date(inicio), ano = d.getUTCFullYear() + (d.getUTCMonth() >= 8 ? 1 : 0);
  const eventos: EventoESPN[] = [];
  // Regular season + playoffs; prior season fills the sample at the start of a season.
  for (const temporada of [ano, ano - 1]) {
    const listas = await Promise.all([2, 3].map((tipo) => ler<{ events?: EventoESPN[] }>(`teams/${id}/schedule?season=${temporada}&seasontype=${tipo}`, 30 * 60_000)));
    for (const l of listas) eventos.push(...(l.events ?? []));
    const recentes = ultimos15NBA(eventos, id, inicio);
    if (recentes.length >= 15) return recentes;
  }
  return ultimos15NBA(eventos, id, inicio);
}

/** Confrontos diretos das duas últimas temporadas (até 6), do calendário do mandante já em cache. */
async function confrontosNBA(casaId: string, foraNome: string, inicio: string): Promise<ConfrontoNBA[]> {
  const d = new Date(inicio), ano = d.getUTCFullYear() + (d.getUTCMonth() >= 8 ? 1 : 0);
  const eventos: EventoESPN[] = [];
  for (const temporada of [ano, ano - 1]) {
    const listas = await Promise.all([2, 3].map((tipo) => ler<{ events?: EventoESPN[] }>(`teams/${casaId}/schedule?season=${temporada}&seasontype=${tipo}`, 30 * 60_000)));
    for (const l of listas) eventos.push(...(l.events ?? []));
  }
  return partidasConcluidasNBA(eventos, casaId, inicio).filter((p) => p.adversario === foraNome).slice(0, 6)
    .map((p) => ({ hora: p.hora, casaPts: p.feitos, foraPts: p.sofridos, mandoDoCasa: p.casa }));
}

type BoxscoreESPN = { boxscore?: { players?: { team?: { id?: string }; statistics?: { names?: string[]; athletes?: { athlete?: { id?: string }; didNotPlay?: boolean; stats?: string[] }[] }[] }[] } };
async function participantes(p: PartidaRecenteNBA, id: string): Promise<PartidaRecenteNBA> {
  try {
    const j = await ler<BoxscoreESPN>(`summary?event=${p.id}`, 24 * 3600_000);
    const t = j.boxscore?.players?.find((x) => x.team?.id === id);
    if (!t?.statistics?.length) return p;
    const ids = t.statistics.flatMap((s) => {
      const min = s.names?.indexOf("MIN") ?? -1;
      return (s.athletes ?? []).filter((a) => !a.didNotPlay && min >= 0 && Number.parseFloat(a.stats?.[min] ?? "0") > 0).flatMap((a) => a.athlete?.id ? [a.athlete.id] : []);
    });
    return ids.length ? { ...p, participantes: ids } : p;
  } catch { return p; }
}

export async function carregarNBA(data: string): Promise<JogoNBA[]> {
  const agora = Date.now();
  const placar = await ler<{ events?: EventoESPN[] }>(`scoreboard?dates=${data.replaceAll("-", "")}`, 60_000);
  const lesoes = await ler<LesoesESPN>("injuries", 10 * 60_000).catch(() => null);
  return await Promise.all((placar.events ?? []).map(async (e): Promise<JogoNBA> => {
    const c = e.competitions?.[0];
    const time = async (lado: "home" | "away"): Promise<TimeNBA> => {
      const t = c?.competitors?.find((x) => x.homeAway === lado);
      const id = t?.team?.id ?? t?.id ?? "";
      // Current injury reports must not leak into past fixtures or distant future predictions.
      const lesoesDisponiveis = lesoes !== null && Date.parse(e.date) > agora && Date.parse(e.date) < agora + 48 * 3600_000;
      const desfalques = lesoesDisponiveis ? desfalquesDoTime(lesoes, id) : [];
      let historicoDisponivel = true;
      let recentes = await partidas(id, e.date).catch(() => { historicoDisponivel = false; return []; });
      if (desfalques.some((d) => d.confirmado)) recentes = await Promise.all(recentes.map((p) => participantes(p, id)));
      const h = historicoNBA(recentes, lado === "home", desfalques, lesoesDisponiveis, historicoDisponivel);
      const campanha = `${h.geral.vitorias}-${h.geral.derrotas}`;
      const campanhaLocal = h.local.jogos ? `${h.local.vitorias}-${h.local.derrotas}` : "";
      const score = t?.score;
      return { ...(id ? { id } : {}), nome: t?.team?.displayName ?? "—", ...(t?.team?.logo ? { logo: t.team.logo } : {}), campanha, campanhaLocal, mediaPontos: h.geral.feitos, historico: h, ...(e.status?.type?.state !== "pre" && score !== undefined ? { placar: typeof score === "object" ? score.value ?? 0 : Number(score) } : {}) };
    };
    const [casa, fora] = await Promise.all([time("home"), time("away")]);
    const confrontos = casa.id ? await confrontosNBA(casa.id, fora.nome, e.date).catch(() => []) : [];
    return { id: e.id, hora: e.date, status: e.status?.type?.shortDetail ?? "", encerrado: Boolean(e.status?.type?.completed), casa, fora, ...(confrontos.length ? { confrontos } : {}) };
  })).then((lista) => lista.sort((a, b) => a.hora.localeCompare(b.hora)));
}
/** Placar final (soma dos pontos) dos jogos encerrados de uma data do scoreboard. */
export async function totaisFinaisNBA(data: string): Promise<Record<string, number>> {
  const { dataResultadoNBA } = await import("./seguranca-esportes");
  if (!dataResultadoNBA(data)) return {};
  const placar = await ler<{ events?: EventoESPN[] }>(`scoreboard?dates=${data.replaceAll("-", "")}`, 2 * 60_000);
  const out: Record<string, number> = {};
  for (const e of placar.events ?? []) {
    if (!e.status?.type?.completed) continue;
    const pts = (e.competitions?.[0]?.competitors ?? []).map((t) => typeof t.score === "object" ? t.score?.value ?? NaN : Number(t.score));
    if (pts.length === 2 && pts.every(Number.isFinite)) out[e.id] = pts.reduce((a, b) => a + b, 0);
  }
  return out;
}

/** Pontos finais de cada time (mandante e visitante) dos jogos encerrados de uma data do scoreboard. */
export async function pontosFinaisNBA(data: string): Promise<Record<string, { casa: number; fora: number }>> {
  const { dataResultadoNBA } = await import("./seguranca-esportes");
  if (!dataResultadoNBA(data)) return {};
  const placar = await ler<{ events?: EventoESPN[] }>(`scoreboard?dates=${data.replaceAll("-", "")}`, 2 * 60_000);
  const out: Record<string, { casa: number; fora: number }> = {};
  for (const e of placar.events ?? []) {
    if (!e.status?.type?.completed) continue;
    const cs = (e.competitions?.[0]?.competitors ?? []) as { homeAway?: string; score?: unknown }[];
    const pts = (t?: { score?: unknown }) => (typeof t?.score === "object" ? (t.score as { value?: number })?.value ?? NaN : Number(t?.score));
    const c = pts(cs.find((t) => t.homeAway === "home")), f = pts(cs.find((t) => t.homeAway === "away"));
    if (Number.isFinite(c) && Number.isFinite(f)) out[e.id] = { casa: c, fora: f };
  }
  return out;
}

/** Os 30 times da NBA (ESPN, 24 h). */
async function timesNBA(): Promise<{ id: string; nome: string; sigla: string; logo?: string }[]> {
  type R = { sports?: { leagues?: { teams?: { team?: { id?: string; displayName?: string; abbreviation?: string; logos?: { href?: string }[] } }[] }[] }[] };
  const j = await ler<R>("teams", 24 * 3600_000);
  return (j.sports?.[0]?.leagues?.[0]?.teams ?? []).flatMap(({ team: t }) => t?.id ? [{ id: t.id, nome: t.displayName ?? t.id, sigla: t.abbreviation ?? "", ...(t.logos?.[0]?.href ? { logo: t.logos[0].href } : {}) }] : []);
}

/** Aba "Pontuação": menor e maior pontuação de cada time na temporada atual (regular + playoffs). */
export async function pontuacaoTimesNBA(): Promise<import("./nba-pontuacao").PontuacaoTimeNBA[]> {
  const { pontuacaoDoTime, temporadaNBA } = await import("./nba-pontuacao");
  const agora = new Date().toISOString(), temporada = temporadaNBA(agora);
  const times = await timesNBA();
  const { estiloTimesNBA, lerStatsTimeNBA } = await import("./nba-pontuacao");
  const stats = new Map<string, import("./nba-pontuacao").StatsTimeNBA>();
  const base = await Promise.all(times.map(async (t) => {
    const [listas, st] = await Promise.all([
      Promise.all([2, 3].map((tipo) => ler<{ events?: EventoESPN[] }>(`teams/${t.id}/schedule?season=${temporada}&seasontype=${tipo}`, 30 * 60_000).catch(() => ({ events: [] })))),
      ler<Parameters<typeof lerStatsTimeNBA>[0]>(`teams/${t.id}/statistics`, 6 * 3600_000).then(lerStatsTimeNBA).catch(() => null),
    ]);
    if (st) stats.set(t.id, st);
    return { ...t, ...pontuacaoDoTime(partidasConcluidasNBA(listas.flatMap((l) => l.events ?? []), t.id, agora)) };
  }));
  const estilos = estiloTimesNBA(stats);
  const lista = base.map((t) => { const e = estilos.get(t.id); return e ? { ...t, estilo: e } : t; });
  return lista.sort((a, b) => (b.maior?.pontos ?? 0) - (a.maior?.pontos ?? 0) || a.nome.localeCompare(b.nome));
}

/**
 * Jogos encerrados desta temporada e da anterior (regular + playoffs), um por jogo, para a conta que aprende com as
 * temporadas (16/12/2026). A temporada passada fica 24 h em memória; a atual, 30 min (mesma leitura da aba Pontuação).
 */
export async function jogosTemporadasNBA(): Promise<{ jogos: import("./nba-retroteste").JogoHist[]; temporada: number }> {
  const { temporadaNBA } = await import("./nba-pontuacao");
  const { montarJogos } = await import("./nba-retroteste");
  const agora = new Date().toISOString(), temporada = temporadaNBA(agora);
  const times = await timesNBA();
  const porTime = new Map<string, { temporada: number; partidas: PartidaRecenteNBA[] }[]>();
  await Promise.all(times.map(async (t) => {
    const temps = await Promise.all([temporada - 1, temporada].map(async (temp) => {
      const ttl = temp === temporada ? 30 * 60_000 : 24 * 3600_000;
      const listas = await Promise.all([2, 3].map((tipo) => ler<{ events?: EventoESPN[] }>(`teams/${t.id}/schedule?season=${temp}&seasontype=${tipo}`, ttl).catch(() => ({ events: [] }))));
      return { temporada: temp, partidas: partidasConcluidasNBA(listas.flatMap((l) => l.events ?? []), t.id, agora) };
    }));
    porTime.set(t.id, temps);
  }));
  const porNome = new Map(times.map((t) => [t.nome, t.id]));
  return { jogos: montarJogos(porTime, (n) => porNome.get(n) ?? null), temporada };
}
