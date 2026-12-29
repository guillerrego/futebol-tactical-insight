import { marcarPronto, usavel } from "./memo";
import { ler, desfalquesDoTime, totaisFinaisNBA, type LesoesESPN } from "./nba.server";
import { alertasJogoNBA, type AlertaJogoNBA } from "./nba-valor";
import { datasPlacarNBA, partidasConcluidasNBA, type EventoESPN } from "./nba-historico";
import { conferirMultiplaNBA, montarMultiplaNBA, ODD_MAX_MULTIPLA_NBA, ODD_MIN_MULTIPLA_NBA, type MultiplaConferidaNBA, type MultiplaNBA } from "./nba-multipla";
import { emLotes } from "./fonte-futebol";
import type { Json } from "@/integrations/supabase/types";
import {
  compactarBoxscoreNBA, jogadoresDoTime, mercadosJogadoresNBA, contextoJogoNBA, MIN_JOGOS_JOGADOR_NBA, VERSAO_BOX_NBA,
  chavePalpiteJogadorNBA, conferirPalpiteJogadorNBA, palpitesJogadoresNBA,
  type BoxscoreCompactoNBA, type MercadoJogadorNBA, type PalpiteJogadorNBA, type PalpiteJogadorNBAConferido,
  type JogadorTemporadaNBA, type ContextoTimeNBA, type EstatNBA, graficoJogadorNBA,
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

/** Boxscores compactos de jogos ENCERRADOS (cache do banco, senão ESPN). Nunca chame com jogo em andamento. */
export function boxscoresNBA(partidas: { id: string; hora: string }[]) { return boxscores(partidas); }

async function boxscores(partidas: { id: string; hora: string }[]): Promise<BoxscoreCompactoNBA[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const faltam = partidas.filter((p) => !memoria.has(p.id));
  for (let i = 0; i < faltam.length; i += 100) {
    const { data } = await supabaseAdmin.from("analises_futebol_cache").select("resposta")
      .in("chave", faltam.slice(i, i + 100).map((p) => CHAVE(p.id)));
    for (const r of data ?? []) lembrar(r.resposta as unknown as BoxscoreCompactoNBA);
  }
  // Boxscores guardados antes da nota da partida (sem `v: 2`) são buscados de novo; se a ESPN falhar, fica o antigo.
  const buscar = partidas.filter((p) => memoria.get(p.id)?.v !== VERSAO_BOX_NBA);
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
      { onConflict: "chave" },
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

/** Dados usados no cálculo de cada jogo (para a múltipla combinada), guardados junto com o resultado. */
export type InternosJogoNBA = { jogadores: JogadorTemporadaNBA[]; box: Map<string, BoxscoreCompactoNBA>; contexto: Record<string, ContextoTimeNBA>; ultimos: Record<string, string[]>; desfalques: { id: string; confirmado: boolean }[];
  /** Posição de cada jogador (elenco da ESPN). */
  posicoes?: Record<string, string> };

type ElencoESPN = { athletes?: { id?: string; position?: { abbreviation?: string } }[] };
/** Posição de cada jogador dos dois times pelo elenco da ESPN (cache de 12 horas); sem resposta, fica vazio. */
async function posicoesDosTimes(ids: string[]): Promise<Record<string, string>> {
  const { posicaoPT } = await import("./nba-funcoes");
  const out: Record<string, string> = {};
  await Promise.all(ids.map(async (id) => {
    const r = await ler<ElencoESPN>(`teams/${id}/roster`, 12 * 3600_000).catch(() => null);
    for (const a of r?.athletes ?? []) { const p = posicaoPT(a.position?.abbreviation); if (a.id && p) out[a.id] = p; }
  }));
  return out;
}
const internos = new Map<string, InternosJogoNBA>();
function guardarInternos(id: string, d: InternosJogoNBA) {
  if (internos.size >= 60) {
    const primeira = internos.keys().next().value;
    if (primeira !== undefined) internos.delete(primeira);
  }
  internos.set(id, d);
}
/** Mercados do jogo e os dados por trás deles; recalcula se os dados saíram da memória. */
export async function dadosJogoNBA(e: Parameters<typeof mercadosJogadoresDoJogo>[0]) {
  let r = await mercadosJogadoresDoJogo(e);
  if (!("erro" in r) && !internos.has(e.eventoId)) {
    resultados.delete(e.eventoId);
    r = await mercadosJogadoresDoJogo(e);
  }
  return { r, d: internos.get(e.eventoId) };
}

export type ResultadoJogadoresNBA = { mercados: MercadoJogadorNBA[]; jogos: { casa: number; fora: number }; geradoEm: string; alertas?: AlertaJogoNBA[] } | { erro: string };
const resultados = new Map<string, { expira: number; valor: Promise<ResultadoJogadoresNBA> }>();

export function mercadosJogadoresDoJogo(e: { eventoId: string; hora: string; casaId: string; casa: string; foraId: string; fora: string }): Promise<ResultadoJogadoresNBA> {
  const salvo = resultados.get(e.eventoId);
  if (salvo && salvo.expira > Date.now() && usavel(salvo.valor)) return salvo.valor;
  const valor = (async (): Promise<ResultadoJogadoresNBA> => {
    const [pc, pf, lesoes, posicoes] = await Promise.all([
      partidasDaTemporada(e.casaId, e.hora), partidasDaTemporada(e.foraId, e.hora),
      ler<LesoesESPN>("injuries", 10 * 60_000).catch(() => null), posicoesDosTimes([e.casaId, e.foraId]),
    ]);
    if (!pc.length || !pf.length) return { erro: "Não foi possível ler a temporada dos times na ESPN." };
    const unicas = [...new Map([...pc, ...pf].map((p) => [p.id, { id: p.id, hora: p.hora }])).values()];
    const box = await boxscores(unicas);
    const doTime = (ids: string[]) => box.filter((b) => ids.includes(b.id));
    const boxCasa = doTime(pc.map((p) => p.id)), boxFora = doTime(pf.map((p) => p.id));
    const jogadores = [...jogadoresDoTime(boxCasa, e.casaId, e.casa), ...jogadoresDoTime(boxFora, e.foraId, e.fora)];
    const contexto = contextoJogoNBA(boxCasa, boxFora, e.casaId, e.foraId, e.hora);
    // Boletim de lesões só vale para jogos das próximas 48 horas.
    const atual = Date.parse(e.hora) > Date.now() && Date.parse(e.hora) < Date.now() + 48 * 3600_000;
    const desfalques = lesoes && atual ? [...desfalquesDoTime(lesoes, e.casaId), ...desfalquesDoTime(lesoes, e.foraId)] : [];
    const ultimos = { [e.casaId]: pc.slice(0, 5).map((p) => p.id), [e.foraId]: pf.slice(0, 5).map((p) => p.id) };
    const mercados = mercadosJogadoresNBA(jogadores, desfalques, ultimos, contexto, undefined, posicoes);
    guardarInternos(e.eventoId, { jogadores, box: new Map(box.map((b) => [b.id, b])), contexto, ultimos, desfalques, posicoes });
    await guardarPalpites(mercados, e);
    return { mercados, jogos: { casa: pc.length, fora: pf.length }, geradoEm: new Date().toISOString(), alertas: alertasJogoNBA(contexto, { [e.casaId]: e.casa, [e.foraId]: e.fora }) };
  })().catch((): ResultadoJogadoresNBA => ({ erro: "Não foi possível calcular os mercados dos jogadores agora." }));
  if (resultados.size >= 200) {
    const primeira = resultados.keys().next().value;
    if (primeira !== undefined) resultados.delete(primeira);
  }
  resultados.set(e.eventoId, { expira: Date.now() + 15 * 60_000, valor }); marcarPronto(valor);
  void valor.then((r) => { if ("erro" in r) resultados.delete(e.eventoId); });
  return valor;
}

/** Jogos do placar da ESPN numa data (AAAA-MM-DD), com os ids dos times. */
export async function placarNBA(data: string) {
  const p = await ler<{ events?: EventoESPN[] }>(`scoreboard?dates=${data.replaceAll("-", "")}`, 60_000);
  return (p.events ?? []).map((e) => {
    const c = e.competitions?.[0]?.competitors ?? [];
    const t = (lado: string) => c.find((x) => x.homeAway === lado);
    return { eventoId: e.id, hora: e.date, iniciado: (e.status?.type?.state ?? "pre") !== "pre",
      casaId: t("home")?.team?.id ?? t("home")?.id ?? "", casa: t("home")?.team?.displayName ?? "—",
      foraId: t("away")?.team?.id ?? t("away")?.id ?? "", fora: t("away")?.team?.displayName ?? "—" };
  });
}

/** Só guarda no histórico jogos que existem no placar da ESPN com esses times (o pedido vem do navegador). */
async function eventoConfere(e: { eventoId: string; hora: string; casaId: string; foraId: string }) {
  const hora = Date.parse(e.hora);
  const datas = [...new Set([5, 3].map((h) => new Date(hora - h * 3600_000).toISOString().slice(0, 10)))];
  for (const d of datas) {
    const lista = await placarNBA(d).catch(() => []);
    if (lista.some((x) => x.eventoId === e.eventoId && x.casaId === e.casaId && x.foraId === e.foraId && !x.iniciado)) return true;
  }
  return false;
}

/** Guarda cada palpite uma vez só (o primeiro cálculo antes do início vale), calculado aqui no servidor. */
async function guardarPalpites(mercados: MercadoJogadorNBA[], e: { eventoId: string; hora: string; casaId: string; casa: string; foraId: string; fora: string }) {
  if (!mercados.length || !(Date.parse(e.hora) > Date.now()) || !(await eventoConfere(e))) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const palpites = palpitesJogadoresNBA(mercados, { id: e.eventoId, hora: e.hora, casa: e.casa, fora: e.fora });
  const { error } = await supabaseAdmin.from("analises_futebol_cache").upsert(
    palpites.map((p) => ({ chave: chavePalpiteJogadorNBA(p), resposta: p as unknown as Json, atualizado_em: new Date().toISOString() })),
    { onConflict: "chave", ignoreDuplicates: true },
  );
  if (error) console.error("Palpites de jogadores NBA", error.message);
}

/** Histórico público dos palpites de jogadores, conferido com o boxscore final da ESPN. */
export async function historicoJogadoresNBA(prefixo = "nba-jogador:"): Promise<PalpiteJogadorNBAConferido[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const lista: PalpiteJogadorNBA[] = [];
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", `${prefixo}%`).order("chave").range(inicio, inicio + 999);
    if (error) throw new Error("Não foi possível carregar o histórico dos jogadores.");
    lista.push(...(data ?? []).map((r) => r.resposta as unknown as PalpiteJogadorNBA));
    if (!data || data.length < 1000) break;
  }
  // Só jogos encerrados no placar da ESPN: boxscore de jogo em andamento nunca é guardado.
  const datas = [...new Set(lista.filter((p) => Date.parse(p.hora) < Date.now()).flatMap((p) => [p.data, ...datasPlacarNBA(p.hora)]))];
  const encerrados = new Set<string>();
  for (const d of datas) for (const id of Object.keys(await totaisFinaisNBA(d).catch(() => ({})))) encerrados.add(id);
  const jogos = [...new Map(lista.filter((p) => encerrados.has(p.id)).map((p) => [p.id, { id: p.id, hora: p.hora }])).values()];
  const box = new Map((await boxscores(jogos)).map((b) => [b.id, b]));
  return lista.map((p) => {
    const b = box.get(p.id);
    return b ? conferirPalpiteJogadorNBA(p, b) : p;
  }).sort((a, b) => b.hora.localeCompare(a.hora) || b.prob - a.prob);
}

const CHAVE_MULTIPLA = (data: string) => `nba-multipla:${data}`;

/**
 * Múltipla do dia: calcula os mercados de jogadores de todos os jogos ainda não iniciados da data
 * (jogos e times vindos do placar da ESPN) e guarda a primeira múltipla montada; depois devolve sempre a guardada.
 */
export async function multiplaDoDia(data: string, somenteGuardada = false): Promise<{ multipla: MultiplaNBA; guardada: boolean } | { erro: string } | { nenhuma: true }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const lerSalva = async () => (await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", CHAVE_MULTIPLA(data)).maybeSingle()).data?.resposta as unknown as MultiplaNBA | undefined;
  const salva = await lerSalva();
  // Faixa de odd 1,45–1,85 (pedido do usuário): a de hoje montada fora dela é refeita enquanto nenhum jogo começou.
  // Um jogador por jogo (pedido do usuário em 12/12/2026): a de hoje com 2 do mesmo jogo também é refeita enquanto nenhum jogo começou.
  const repeteJogo = !!salva && new Set(salva.pernas.map((p) => p.eventoId)).size < salva.pernas.length;
  // Odds reais da Velvet (16/12/2026, pedido do usuário): a de hoje montada sem procurar na Velvet é refeita enquanto nenhum jogo começou.
  const foraDaFaixa = !!salva && ((salva.oddEstimada < ODD_MIN_MULTIPLA_NBA || salva.oddEstimada > ODD_MAX_MULTIPLA_NBA) || repeteJogo || !salva.velvet) && salva.pernas.every((p) => Date.parse(p.hora) > Date.now());
  if (salva && (!foraDaFaixa || somenteGuardada)) return { multipla: salva, guardada: true };
  if (somenteGuardada) return { nenhuma: true };
  const jogos = (await placarNBA(data).catch(() => [])).filter((j) => !j.iniciado && Date.parse(j.hora) > Date.now() && j.casaId && j.foraId);
  if (!jogos.length) return { erro: "Nenhum jogo desta data ainda por começar para montar a múltipla." };
  const resultados = await emLotes(jogos, 2, async (j) => ({ j, r: await mercadosJogadoresDoJogo(j) }));
  const { oddsJogadoresVelvet } = await import("./odds-velvet.functions");
  const nomeJogo = (j: { casa: string; fora: string }) => `${j.fora} @ ${j.casa}`;
  const velvet = await oddsJogadoresVelvet(resultados.flatMap(({ j, r }) => ("mercados" in r ? r.mercados : []).filter((m) => !m.duvida).map((m) => ({ jogo: nomeJogo(j), hora: j.hora, mercado: `${m.jogador} · ${m.nome}` }))));
  const jogoPorId = new Map(resultados.map(({ j }) => [j.eventoId, j]));
  const multipla = { ...montarMultiplaNBA(resultados.map(({ j, r }) => ({ jogo: { id: j.eventoId, hora: j.hora, casa: j.casa, fora: j.fora }, mercados: "mercados" in r ? r.mercados : [] })), data, Date.now(),
    (id, m) => { const j = jogoPorId.get(id); return j ? velvet.get(`${nomeJogo(j)}|${m.jogador} · ${m.nome}`) : undefined; }), velvet: true };
  if (multipla.pernas.length < 2) return { erro: "Não deu para chegar numa odd de 1,45 a 1,85 com jogadores de 80% ou mais, um por jogo, hoje (poucos jogos ou poucas linhas)." };
  const { error } = await supabaseAdmin.from("analises_futebol_cache").upsert(
    { chave: CHAVE_MULTIPLA(data), resposta: multipla as unknown as Json, atualizado_em: new Date().toISOString() },
    { onConflict: "chave", ignoreDuplicates: !foraDaFaixa },
  );
  if (error) console.error("Múltipla NBA", error.message);
  // Se outra pessoa guardou ao mesmo tempo, vale a que ficou no banco.
  const final = (await lerSalva()) ?? multipla;
  return { multipla: final, guardada: !error };
}

/** Histórico das múltiplas do dia, conferidas com os boxscores finais. */
export async function historicoMultiplasNBA(prefixo = "nba-multipla:"): Promise<MultiplaConferidaNBA[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", `${prefixo}%`).order("chave", { ascending: false }).limit(400);
  if (error) throw new Error("Não foi possível carregar as múltiplas.");
  const lista = (data ?? []).map((r) => r.resposta as unknown as MultiplaNBA);
  const datas = [...new Set(lista.flatMap((m) => m.pernas.filter((p) => Date.parse(p.hora) < Date.now()).flatMap((p) => [5, 3].map((h) => new Date(Date.parse(p.hora) - h * 3600_000).toISOString().slice(0, 10)))))];
  const encerrados = new Set<string>();
  for (const d of datas) for (const id of Object.keys(await totaisFinaisNBA(d).catch(() => ({})))) encerrados.add(id);
  const jogos = [...new Map(lista.flatMap((m) => m.pernas).filter((p) => encerrados.has(p.eventoId)).map((p) => [p.eventoId, { id: p.eventoId, hora: p.hora }])).values()];
  const box = new Map((await boxscores(jogos)).map((b) => [b.id, b]));
  return lista.map((m) => conferirMultiplaNBA(m, box));
}

const CHAVE_ODD50 = (data: string) => `nba-odd50:${data}`;
/**
 * Múltipla odd ~50 (principais jogadores, linha = último jogo, odds altas). A primeira montada no dia fica guardada
 * e é conferida com os boxscores finais. Odds estimadas (a 99play não expõe odds de jogadores).
 */
export async function multiplaOdd50(data: string, somenteGuardada = false) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { pernasUltimoJogoNBA, montarOdd50 } = await import("./nba-odd50");
  const lerSalva = async () => (await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", CHAVE_ODD50(data)).maybeSingle()).data?.resposta as unknown as MultiplaNBA | undefined;
  let m = await lerSalva();
  // Múltipla de hoje montada antes da análise dos últimos 5 e 10 jogos: pode ser remontada enquanto nenhum jogo começou.
  const semForma = !!m && (!m.pernas.some((p) => "forma" in p) || !m.velvet) && m.pernas.every((p) => Date.parse(p.hora) > Date.now());
  if (!m || (semForma && !somenteGuardada)) {
    if (somenteGuardada) return { nenhuma: true as const };
    const jogos = (await placarNBA(data).catch(() => [])).filter((j) => !j.iniciado && Date.parse(j.hora) > Date.now() && j.casaId && j.foraId);
    if (!jogos.length) return { erro: "Nenhum jogo desta data ainda por começar." };
    const cands = (await emLotes(jogos, 2, async (j) => {
      const { r, d } = await dadosJogoNBA(j);
      if ("erro" in r || !d) return [];
      const elegiveis = new Map<string, boolean>();
      for (const x of r.mercados) elegiveis.set(x.jogadorId, (elegiveis.get(x.jogadorId) ?? false) || x.duvida);
      return pernasUltimoJogoNBA({ id: j.eventoId, hora: j.hora, casa: j.casa, fora: j.fora }, d.jogadores, d.contexto, elegiveis);
    })).flat();
    // Odd real da Velvet em cada perna quando ela tem a linha (16/12/2026); senão a estimada.
    const { oddsJogadoresVelvet } = await import("./odds-velvet.functions");
    const velvet = await oddsJogadoresVelvet(cands.map((c) => ({ jogo: c.jogo, hora: c.hora, mercado: `${c.jogador} · ${c.nome}` })));
    for (const c of cands) { const o = velvet.get(`${c.jogo}|${c.jogador} · ${c.nome}`); if (o) { c.oddEstimada = o; c.oddVelvet = true; } }
    const montada = montarOdd50(cands, data);
    const nova = montada ? { ...montada, velvet: true } : null;
    if (!nova) return { erro: "Não deu para chegar perto de odd 50 com os principais jogadores de hoje (poucos jogos ou poucas linhas de odd alta)." };
    await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: CHAVE_ODD50(data), resposta: nova as unknown as Json, atualizado_em: new Date().toISOString() }, { onConflict: "chave", ignoreDuplicates: !semForma });
    m = (await lerSalva()) ?? nova;
  }
  const encerrados = new Set<string>();
  const datas = [...new Set(m.pernas.filter((p) => Date.parse(p.hora) < Date.now()).flatMap((p) => [5, 3].map((h) => new Date(Date.parse(p.hora) - h * 3600_000).toISOString().slice(0, 10))))];
  for (const dd of datas) for (const id of Object.keys(await totaisFinaisNBA(dd).catch(() => ({})))) encerrados.add(id);
  const jogosFim = [...new Map(m.pernas.filter((p) => encerrados.has(p.eventoId)).map((p) => [p.eventoId, { id: p.eventoId, hora: p.hora }])).values()];
  const box = new Map((jogosFim.length ? await boxscores(jogosFim) : []).map((b) => [b.id, b]));
  return { multipla: conferirMultiplaNBA(m, box) };
}

const cache2J = new Map<string, { expira: number; valor: Promise<{ lista: import("./nba-dois-jogos").Destaque2J[] } | { erro: string }> }>();

/** "Forma nos últimos N jogos": o mercado em que cada principal jogador mais se destacou (15 minutos em memória). */
export function destaquesDoisJogos(data: string, n = 1) {
  const k = `${data}:${n}`;
  const c = cache2J.get(k);
  if (c && c.expira > Date.now() && usavel(c.valor)) return c.valor;
  const valor = (async () => {
    const { destaquesDoisJogosNBA } = await import("./nba-dois-jogos");
    const jogos = (await placarNBA(data).catch(() => [])).filter((j) => !j.iniciado && Date.parse(j.hora) > Date.now() && j.casaId && j.foraId);
    if (!jogos.length) return { erro: "Nenhum jogo desta data ainda por começar." };
    const lista = (await emLotes(jogos, 2, async (j) => {
      const { r, d } = await dadosJogoNBA(j);
      if ("erro" in r || !d) return [];
      const elegiveis = new Map<string, boolean>();
      for (const x of r.mercados) elegiveis.set(x.jogadorId, (elegiveis.get(x.jogadorId) ?? false) || x.duvida);
      return destaquesDoisJogosNBA({ id: j.eventoId, hora: j.hora, casa: j.casa, fora: j.fora }, d.jogadores, d.contexto, elegiveis, n);
    })).flat().sort((a, b) => b.prob - a.prob || b.destaque - a.destaque);
    // "Forma no último jogo": cada palpite fica guardado uma vez, antes do jogo, para as estatísticas (o primeiro vale).
    if (n === 1 && lista.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { palpiteFormaNBA, chavePalpiteFormaNBA } = await import("./nba-dois-jogos");
      const linhas = lista.filter((d) => Date.parse(d.hora) > Date.now()).map((d) => ({ chave: chavePalpiteFormaNBA(d), resposta: palpiteFormaNBA(d) as unknown as Json, atualizado_em: new Date().toISOString() }));
      if (linhas.length) await supabaseAdmin.from("analises_futebol_cache").upsert(linhas, { onConflict: "chave", ignoreDuplicates: true }).then(({ error }) => { if (error) console.error("Forma NBA", error.message); });
    }
    return { lista };
  })();
  cache2J.set(k, { expira: Date.now() + 15 * 60_000, valor }); marcarPronto(valor);
  valor.catch(() => cache2J.delete(k));
  return valor;
}

/**
 * Desfalques para a calculadora de pontos (pedido do usuário): boletim de lesões da ESPN e a média de pontos de cada
 * desfalcado nos últimos 15 jogos do time. Só vale para jogos das próximas 48 horas (antes disso o boletim muda).
 */
export async function desfalquesCalcNBA(casaId: string, foraId: string, hora: string) {
  const { impactoDesfalquesNBA } = await import("./nba-pontuacao");
  const vazio = { perda: 0, lista: [] as import("./nba-pontuacao").DesfalqueCalcNBA[] };
  const t = Date.parse(hora);
  if (!(t > Date.now() - 3 * 3600_000 && t < Date.now() + 48 * 3600_000)) return { casa: vazio, fora: vazio, disponivel: false };
  const [pc, pf, lesoes] = await Promise.all([partidasDaTemporada(casaId, hora), partidasDaTemporada(foraId, hora), ler<LesoesESPN>("injuries", 10 * 60_000).catch(() => null)]);
  if (!lesoes) return { casa: vazio, fora: vazio, disponivel: false };
  const lado = async (id: string, partidas: { id: string; hora: string }[]) => {
    const des = desfalquesDoTime(lesoes, id);
    if (!des.length) return vazio;
    const recentes = partidas.slice(0, 15);
    const box = await boxscores(recentes.map((p) => ({ id: p.id, hora: p.hora })));
    return impactoDesfalquesNBA(jogadoresDoTime(box, id, ""), des, partidas.slice(0, 5).map((p) => p.id));
  };
  const [casa, fora] = await Promise.all([lado(casaId, pc), lado(foraId, pf)]);
  return { casa, fora, disponivel: true };
}

const cacheNotas = new Map<string, { expira: number; valor: Promise<{ lista: import("./nba-notas").NotaJogadorNBA[] } | { erro: string }> }>();

/** "⭐ Nota dos jogadores": nota da partida (Game Score) dos jogadores dos jogos do dia ainda por começar (15 min em memória). */
export function notasDoDiaNBA(data: string) {
  const c = cacheNotas.get(data);
  if (c && c.expira > Date.now() && usavel(c.valor)) return c.valor;
  const valor = (async () => {
    const { notasJogadoresNBA } = await import("./nba-notas");
    const jogos = (await placarNBA(data).catch(() => [])).filter((j) => !j.iniciado && Date.parse(j.hora) > Date.now() && j.casaId && j.foraId);
    if (!jogos.length) return { erro: "Nenhum jogo desta data ainda por começar." };
    const lista = (await emLotes(jogos, 2, async (j) => {
      const { r, d } = await dadosJogoNBA(j);
      if ("erro" in r || !d) return [];
      const duvidas = new Set(d.desfalques.filter((x) => !x.confirmado).map((x) => x.id));
      const fora = new Set(d.desfalques.filter((x) => x.confirmado).map((x) => x.id));
      return notasJogadoresNBA({ id: j.eventoId, hora: j.hora, casa: j.casa, fora: j.fora }, d.jogadores.filter((x) => !fora.has(x.id)), duvidas);
    })).flat();
    return { lista };
  })();
  cacheNotas.set(data, { expira: Date.now() + 15 * 60_000, valor }); marcarPronto(valor);
  valor.catch(() => cacheNotas.delete(data));
  return valor;
}

/**
 * Gráfico de palitos (últimos 10 jogos) de vários jogadores de uma vez, para as seções da aba Jogadores
 * que não trazem o gráfico pronto: múltiplas, odd ~50, destaques dos últimos jogos (17/12/2026, pedido do usuário).
 * Usa os dados já lidos de cada jogo (memória); jogo sem dados é lido uma vez.
 */
export async function graficosJogadoresNBA(itens: { eventoId: string; hora: string; casaId: string; casa: string; foraId: string; fora: string; jogadorId: string; estat: EstatNBA }[]) {
  const porJogo = new Map<string, typeof itens>();
  for (const i of itens) porJogo.set(i.eventoId, [...(porJogo.get(i.eventoId) ?? []), i]);
  const out: Record<string, { valor: number; hora: string }[]> = {};
  for (const lista of porJogo.values()) {
    const { d } = await dadosJogoNBA(lista[0]!).catch(() => ({ d: undefined }));
    if (!d) continue;
    for (const i of lista) {
      const jog = d.jogadores.find((x) => x.id === i.jogadorId);
      if (jog) out[`${i.eventoId}:${i.jogadorId}:${i.estat}`] = graficoJogadorNBA(jog.jogos, i.estat);
    }
  }
  return out;
}
