// Aba "Pontuação" da NBA (pedido do usuário): menor e maior pontuação de cada time na temporada.
import type { PartidaRecenteNBA } from "./nba-historico";

export type JogoMarca = { pontos: number; adversario: string; casa: boolean; hora: string };
export type PontuacaoTimeNBA = { id: string; nome: string; sigla: string; logo?: string; jogos: number; media: number; menor: JogoMarca | null; maior: JogoMarca | null; estilo?: EstiloTimeNBA;
  /** Pontos sofridos por jogo e o total dos jogos (marcados + sofridos): média, menor, maior e desvio-padrão. */
  sofridos?: number; totais?: { media: number; menor: number; maior: number; desvio: number };
  /** Desvio-padrão dos pontos marcados. */
  desvioFeitos?: number;
  /** Fase recente (teste A/B de 15/12/2026): pontos feitos e sofridos nos últimos 10 jogos, com peso maior nos mais novos. */
  recente?: { feitos: number; sofridos: number; jogos: number };
  /** Jogos da temporada, do mais novo para o mais antigo (versão completa da calculadora, 15/12/2026): adversário, em casa?, feitos, sofridos, hora. */
  historico?: { a: string; c: boolean; f: number; s: number; h: string }[] };

/** Médias por jogo da ESPN usadas para o jeito de jogar. */
export type StatsTimeNBA = { fga: number; fta: number; oreb: number; tov: number; pts: number; tpa: number };
export type NivelNBA = "alto" | "médio" | "baixo";
/**
 * Jeito de jogar: posses por jogo (FGA + 0,44 × FTA − rebotes ofensivos + erros), pontos a cada 100 posses e parte
 * dos arremessos que são de 3. Alto/médio/baixo = terço de cima, do meio ou de baixo da liga.
 */
export type EstiloTimeNBA = { posses: number; ritmo: NivelNBA; pontos100: number; eficiencia: NivelNBA; tres: number; chuteDe3: NivelNBA };

/** Menor e maior número de pontos marcados (o jogo mais recente em caso de empate) e a média. */
export function pontuacaoDoTime(partidas: PartidaRecenteNBA[]): Pick<PontuacaoTimeNBA, "jogos" | "media" | "menor" | "maior" | "sofridos" | "totais" | "desvioFeitos" | "recente" | "historico"> {
  if (!partidas.length) return { jogos: 0, media: 0, menor: null, maior: null };
  const tot = partidas.map((p) => p.feitos + p.sofridos);
  const mt = tot.reduce((s, x) => s + x, 0) / tot.length;
  const desvio = tot.length > 1 ? Math.sqrt(tot.reduce((s, x) => s + (x - mt) ** 2, 0) / (tot.length - 1)) : 0;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const mf = partidas.reduce((s, p) => s + p.feitos, 0) / partidas.length;
  const desvioFeitos = partidas.length > 1 ? Math.sqrt(partidas.reduce((s, p) => s + (p.feitos - mf) ** 2, 0) / (partidas.length - 1)) : 0;
  const extra = { sofridos: r1(partidas.reduce((s, p) => s + p.sofridos, 0) / partidas.length), totais: { media: r1(mt), menor: Math.min(...tot), maior: Math.max(...tot), desvio: r1(desvio) }, desvioFeitos: r1(desvioFeitos) };
  const marca = (p: PartidaRecenteNBA): JogoMarca => ({ pontos: p.feitos, adversario: p.adversario, casa: p.casa, hora: p.hora });
  // partidas vêm do mais recente para o mais antigo: o primeiro encontrado é o mais recente.
  const menor = partidas.reduce((a, p) => (p.feitos < a.feitos ? p : a));
  const maior = partidas.reduce((a, p) => (p.feitos > a.feitos ? p : a));
  const recente = faseRecenteNBA(partidas);
  const historico = partidas.map((p) => ({ a: p.adversario, c: p.casa, f: p.feitos, s: p.sofridos, h: p.hora }));
  return { jogos: partidas.length, media: Math.round(partidas.reduce((s, p) => s + p.feitos, 0) / partidas.length * 10) / 10, menor: marca(menor), maior: marca(maior), ...extra, ...(recente ? { recente } : {}), historico };
}

// ---------- Fase recente (teste A/B pedido pelo usuário em 15/12/2026) ----------
/** Jogos olhados, peso por jogo para trás e quanto da diferença para a temporada entra na conta. */
export const JOGOS_RECENTES_NBA = 10, PESO_JOGO_ANTERIOR_NBA = 0.85, PESO_RECENTE_NBA = 0.35, LIMITE_FASE_NBA = 0.1;

/**
 * Pontos feitos e sofridos nos últimos 10 jogos (o mais novo pesa 1, o anterior 0,85, …). Cada jogo é limitado à média
 * da temporada ± 2 desvios, para uma prorrogação ou um jogo fora da curva não puxar a fase sozinho. Precisa de 5+ jogos.
 */
export function faseRecenteNBA(partidas: PartidaRecenteNBA[]): { feitos: number; sofridos: number; jogos: number } | null {
  if (partidas.length < 5) return null;
  const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const dp = (xs: number[], m: number) => (xs.length > 1 ? Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)) : 0);
  const mf = media(partidas.map((p) => p.feitos)), ms = media(partidas.map((p) => p.sofridos));
  const df = dp(partidas.map((p) => p.feitos), mf) || 12, ds = dp(partidas.map((p) => p.sofridos), ms) || 12;
  const limitar = (x: number, m: number, d: number) => Math.min(m + 2 * d, Math.max(m - 2 * d, x));
  const ultimos = partidas.slice(0, JOGOS_RECENTES_NBA);
  let peso = 1, soma = 0, feitos = 0, sofridos = 0;
  for (const p of ultimos) { feitos += limitar(p.feitos, mf, df) * peso; sofridos += limitar(p.sofridos, ms, ds) * peso; soma += peso; peso *= PESO_JOGO_ANTERIOR_NBA; }
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { feitos: r1(feitos / soma), sofridos: r1(sofridos / soma), jogos: ultimos.length };
}

/** Fator da fase: recente ÷ temporada, limitado a ±10%, e só 35% dele entra na conta. */
const fatorFase = (recente: number | undefined, temporada: number | undefined) => {
  if (!recente || !temporada) return 1;
  const f = Math.min(1 + LIMITE_FASE_NBA, Math.max(1 - LIMITE_FASE_NBA, recente / temporada));
  return 1 + PESO_RECENTE_NBA * (f - 1);
};

export type ProjecaoRecenteNBA = { total: number; pontosCasa: number; pontosFora: number;
  /** Fatores aplicados: ataque de cada time (pontos feitos) e defesa (pontos sofridos); 1 = sem mudança. */
  fatores: { ataqueCasa: number; defesaCasa: number; ataqueFora: number; defesaFora: number } };

/**
 * Versão "com fase recente" da calculadora: os pontos de cada lado (antes dos desfalques) multiplicados pelo fator do
 * ataque dele e pelo da defesa do adversário nos últimos 10 jogos; os desfalques saem depois, como na conta normal.
 * Sem fase (menos de 5 jogos), devolve null.
 */
export function projecaoRecenteNBA(p: ProjecaoJogoNBA, casa: PontuacaoTimeNBA, fora: PontuacaoTimeNBA): ProjecaoRecenteNBA | null {
  if (!casa.recente || !fora.recente) return null;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  const ataqueCasa = fatorFase(casa.recente.feitos, casa.media), defesaCasa = fatorFase(casa.recente.sofridos, casa.sofridos);
  const ataqueFora = fatorFase(fora.recente.feitos, fora.media), defesaFora = fatorFase(fora.recente.sofridos, fora.sofridos);
  const pontosCasa = (p.pontosCasa + p.perdaCasa) * ataqueCasa * defesaFora - p.perdaCasa;
  const pontosFora = (p.pontosFora + p.perdaFora) * ataqueFora * defesaCasa - p.perdaFora;
  return { total: r1(pontosCasa + pontosFora), pontosCasa: r1(pontosCasa), pontosFora: r1(pontosFora),
    fatores: { ataqueCasa: r3(ataqueCasa), defesaCasa: r3(defesaCasa), ataqueFora: r3(ataqueFora), defesaFora: r3(defesaFora) } };
}

// ---------- Versão completa (teste pedido pelo usuário em 15/12/2026) ----------
/**
 * Quatro ajustes a mais sobre a conta normal (com desfalques), cada um limitado:
 * 1. Casa e fora: ataque e defesa de cada time no mando do jogo (casa em casa, visitante fora) contra a temporada,
 *    50% da diferença × n/(n+10), até ±5% — no lugar do bônus fixo de mando (±1,25).
 * 2. Cansaço: jogo no dia seguinte a outro (< 36 h) tira 2% dos pontos do time e dá 1% ao adversário (defesa cansada);
 *    os dois jogos fora de casa tiram mais 1% (viagem).
 * 3. Confronto direto: média do total nos jogos entre os dois nesta temporada; 25% × n/(n+3) da diferença, até ±5 pontos.
 * 4. Movimento da linha: se a linha principal da 99play andou 1+ ponto desde a primeira leitura, 50% do movimento, até ±5.
 * Os ajustes 3 e 4 são divididos entre os times na proporção dos pontos. Devolve também o efeito de cada um no total.
 */
export type AjusteCalcNBA = { nome: string; pontos: number; detalhe: string };
export type ProjecaoCompletaNBA = { total: number; pontosCasa: number; pontosFora: number; ajustes: AjusteCalcNBA[] };

const igualNome = (a: string, b: string) => { const n = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "").trim(); const x = n(a), y = n(b); return !!x && !!y && (x === y || x.endsWith(y.split(" ").pop()!) || y.endsWith(x.split(" ").pop()!)); };

export function projecaoCompletaNBA(p: ProjecaoJogoNBA, casa: PontuacaoTimeNBA, fora: PontuacaoTimeNBA, hora: string, linhas: { abertura?: number | undefined; atual?: number | undefined } = {}): ProjecaoCompletaNBA {
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const ajustes: AjusteCalcNBA[] = [];
  let pc = p.pontosCasa, pf = p.pontosFora;
  const registrar = (nome: string, antes: number, detalhe: string) => { const d = r1(pc + pf - antes); if (d !== 0) ajustes.push({ nome, pontos: d, detalhe }); };
  const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  // 1. Casa e fora
  {
    const antes = pc + pf;
    const fator = (xs: number[], temporada: number | undefined) => {
      if (!temporada || xs.length < 3) return 1;
      const f = 1 + 0.5 * (media(xs) / temporada - 1) * xs.length / (xs.length + 10);
      return Math.min(1.05, Math.max(0.95, f));
    };
    const hc = (casa.historico ?? []).filter((x) => x.c), hf = (fora.historico ?? []).filter((x) => !x.c);
    const atqC = fator(hc.map((x) => x.f), casa.media), defC = fator(hc.map((x) => x.s), casa.sofridos);
    const atqF = fator(hf.map((x) => x.f), fora.media), defF = fator(hf.map((x) => x.s), fora.sofridos);
    if (hc.length >= 3 && hf.length >= 3) {
      pc = (pc - VANTAGEM_CASA_NBA / 2) * atqC * defF;
      pf = (pf + VANTAGEM_CASA_NBA / 2) * atqF * defC;
      registrar("Casa e fora", antes, `${casa.nome} em casa e ${fora.nome} fora nesta temporada (${hc.length} e ${hf.length} jogos)`);
    }
  }
  // 2. Cansaço
  {
    const antes = pc + pf;
    const t = Date.parse(hora);
    const ultimo = (h: PontuacaoTimeNBA["historico"]) => (h ?? []).find((x) => Date.parse(x.h) < t);
    const notas: string[] = [];
    const cansado = (time: PontuacaoTimeNBA, emCasa: boolean) => {
      const u = ultimo(time.historico);
      if (!u || t - Date.parse(u.h) > 36 * 3600_000) return { proprio: 1, adversario: 1 };
      const viagem = !u.c && !emCasa;
      notas.push(`${time.nome} jogou ontem${viagem ? " (dois jogos fora)" : ""}`);
      return { proprio: 0.98 * (viagem ? 0.99 : 1), adversario: 1.01 };
    };
    const cc = cansado(casa, true), cf = cansado(fora, false);
    pc = pc * cc.proprio * cf.adversario;
    pf = pf * cf.proprio * cc.adversario;
    registrar("Cansaço", antes, notas.join("; "));
  }
  // 3. Confronto direto
  {
    const antes = pc + pf;
    const jogos = (casa.historico ?? []).filter((x) => Date.parse(x.h) < Date.parse(hora) && igualNome(x.a, fora.nome));
    if (jogos.length) {
      const dif = media(jogos.map((x) => x.f + x.s)) - (pc + pf);
      const d = Math.min(5, Math.max(-5, 0.25 * dif * jogos.length / (jogos.length + 3)));
      const tot = pc + pf; pc += d * pc / tot; pf += d * pf / tot;
      registrar("Confronto direto", antes, `${jogos.length} jogo(s) entre os dois nesta temporada, total médio ${r1(media(jogos.map((x) => x.f + x.s)))}`);
    }
  }
  // 4. Movimento da linha
  {
    const antes = pc + pf;
    if (linhas.abertura !== undefined && linhas.atual !== undefined && Math.abs(linhas.atual - linhas.abertura) >= 1) {
      const d = Math.min(5, Math.max(-5, 0.5 * (linhas.atual - linhas.abertura)));
      const tot = pc + pf; pc += d * pc / tot; pf += d * pf / tot;
      registrar("Movimento da linha", antes, `linha da 99play foi de ${linhas.abertura} para ${linhas.atual}`);
    }
  }
  return { total: r1(pc + pf), pontosCasa: r1(pc), pontosFora: r1(pf), ajustes };
}

/** Temporada da ESPN para uma data (a de 2026-27 é 2027). */
export const temporadaNBA = (iso: string) => { const d = new Date(iso); return d.getUTCFullYear() + (d.getUTCMonth() >= 8 ? 1 : 0); };

const nivel = (v: number, todos: number[]): NivelNBA => {
  const ord = [...todos].sort((a, b) => a - b), n = ord.length;
  const corte1 = ord[Math.floor(n / 3)] ?? v, corte2 = ord[Math.floor(2 * n / 3)] ?? v;
  return v >= corte2 ? "alto" : v < corte1 ? "baixo" : "médio";
};

/** Jeito de jogar de cada time, comparado com o resto da liga (times sem dados ficam sem estilo). */
export function estiloTimesNBA(stats: Map<string, StatsTimeNBA>): Map<string, EstiloTimeNBA> {
  const base = [...stats].filter(([, s]) => s.fga > 0).map(([id, s]) => {
    const posses = s.fga + 0.44 * s.fta - s.oreb + s.tov;
    return { id, posses, pontos100: posses > 0 ? s.pts / posses * 100 : 0, tres: s.fga > 0 ? s.tpa / s.fga * 100 : 0 };
  });
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return new Map(base.map((b) => [b.id, {
    posses: r1(b.posses), ritmo: nivel(b.posses, base.map((x) => x.posses)),
    pontos100: r1(b.pontos100), eficiencia: nivel(b.pontos100, base.map((x) => x.pontos100)),
    tres: Math.round(b.tres), chuteDe3: nivel(b.tres, base.map((x) => x.tres)),
  }]));
}

/** Lê as médias por jogo da resposta `teams/{id}/statistics` da ESPN. */
export function lerStatsTimeNBA(j: { results?: { stats?: { categories?: { stats?: { name?: string; value?: number }[] }[] } } }): StatsTimeNBA | null {
  const v = new Map<string, number>();
  for (const c of j.results?.stats?.categories ?? []) for (const s of c.stats ?? []) if (s.name && typeof s.value === "number") v.set(s.name, s.value);
  const g = (n: string) => v.get(n);
  const fga = g("avgFieldGoalsAttempted"), fta = g("avgFreeThrowsAttempted"), oreb = g("avgOffensiveRebounds"), tov = g("avgTurnovers"), pts = g("avgPoints"), tpa = g("avgThreePointFieldGoalsAttempted");
  if ([fga, fta, oreb, tov, pts].some((x) => x === undefined)) return null;
  return { fga: fga!, fta: fta!, oreb: oreb!, tov: tov!, pts: pts!, tpa: tpa ?? 0 };
}

function normal(x: number) {
  // Aproximação de Abramowitz-Stegun da distribuição normal acumulada.
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp(-x * x / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

export const DESVIO_PADRAO_TOTAL_NBA = 18, VANTAGEM_CASA_NBA = 2.5;

export type ProjecaoJogoNBA = {
  posses: number; pontosCasa: number; pontosFora: number; total: number; desvio: number;
  /** Desvio estimado pelo maior − menor total de cada time ÷ 4 e pelo desvio real dos totais. */
  desvioFaixa: number; desvioReal: number;
  linhas: { linha: number; mais: number; menos: number }[];
  /** Pontos de cada time: variação usada e chance de mais/menos em linhas em volta do esperado (e a da casa). */
  casa: PontosTimeProjecao; fora: PontosTimeProjecao;
  /** Ritmo médio da liga (posses por jogo) usado para juntar o ritmo dos dois times. */
  ritmoLiga: number;
  /** Ataque (pontos a cada 100 posses) e defesa (pontos cedidos a cada 100 posses) de cada time, com o nível na liga. */
  ataqueDefesa: { casa: AtaqueDefesaNBA; fora: AtaqueDefesaNBA };
  /** Pontos tirados de cada time pelos desfalques (0 sem desfalques). */
  perdaCasa: number; perdaFora: number;
};
export type AtaqueDefesaNBA = { ataque: number; nivelAtaque: NivelNBA; defesa: number; nivelDefesa: NivelNBA };

// ---------- Desfalques na calculadora (pedido do usuário) ----------
/** Parte dos pontos do jogador que o time perde sem ele (o resto os outros cobrem); "Dúvida" conta metade. */
export const PERDA_FORA_NBA = 0.5, PERDA_DUVIDA_NBA = 0.25, PERDA_MAX_TIME_NBA = 18;
export type DesfalqueCalcNBA = { nome: string; status: string; media: number; jogou: number; perda: number };

/**
 * Pontos que o time perde pelos desfalques: média de pontos do jogador × 50% (fora) ou 25% (dúvida) × parte dos
 * últimos 5 jogos do time em que ele jogou — quem já está fora há tempo já está na média do time e não conta de novo.
 * Até 18 pontos por time.
 */
export function impactoDesfalquesNBA(jogadores: { id: string; nome: string; jogos: { jogo: string; pts: number; min: number }[] }[],
  desfalques: { id: string; nome: string; status: string; confirmado: boolean }[], ultimosJogos: string[]): { perda: number; lista: DesfalqueCalcNBA[] } {
  const lista: DesfalqueCalcNBA[] = [];
  for (const d of desfalques) {
    const j = jogadores.find((x) => x.id === d.id);
    const jogados = j?.jogos.filter((g) => g.min > 0) ?? [];
    if (!j || !jogados.length) continue;
    const media = jogados.reduce((s, g) => s + g.pts, 0) / jogados.length;
    const jogou = ultimosJogos.length ? ultimosJogos.filter((id) => jogados.some((g) => g.jogo === id)).length / ultimosJogos.length : 1;
    const perda = media * (d.confirmado ? PERDA_FORA_NBA : PERDA_DUVIDA_NBA) * jogou;
    if (perda < 0.3) continue;
    lista.push({ nome: d.nome || j.nome, status: d.confirmado ? "Fora" : "Dúvida", media: Math.round(media * 10) / 10, jogou: Math.round(jogou * 100), perda: Math.round(perda * 10) / 10 });
  }
  lista.sort((a, b) => b.perda - a.perda);
  return { perda: Math.round(Math.min(PERDA_MAX_TIME_NBA, lista.reduce((s, x) => s + x.perda, 0)) * 10) / 10, lista };
}

/** Nível de um valor entre os da liga (terço de cima = "alto"). */
function nivelNaLiga(v: number, liga: number[]): NivelNBA {
  if (liga.length < 3) return "médio";
  const ord = [...liga].sort((a, b) => a - b), t1 = ord[Math.floor(ord.length / 3)]!, t2 = ord[Math.floor(2 * ord.length / 3)]!;
  return v >= t2 ? "alto" : v < t1 ? "baixo" : "médio";
}
export type PontosTimeProjecao = { pontos: number; desvio: number; linhas: { linha: number; mais: number; menos: number }[] };
export const DESVIO_PADRAO_TIME_NBA = 12;

/**
 * Variação dos pontos de um time: média entre o desvio real dos pontos marcados e (maior − menor) ÷ 4, entre 9 e
 * 16 (12 sem dados, o típico de um time na NBA).
 */
export function desvioTimeNBA(t: PontuacaoTimeNBA) {
  const xs = [t.desvioFeitos, t.menor && t.maior && t.jogos >= 5 ? (t.maior.pontos - t.menor.pontos) / 4 : undefined].filter((x): x is number => x !== undefined && x > 0);
  return Math.min(16, Math.max(9, xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : DESVIO_PADRAO_TIME_NBA));
}

/** Linhas de pontos de um time em volta do esperado (±6, de 3 em 3) mais a da casa, com chance de mais e menos. */
export function linhasTimeNBA(pontos: number, desvio: number, linhaCasa?: number) {
  const base = Math.round(pontos) + 0.5;
  return [...new Set([-6, -3, 0, 3, 6].map((d) => base + d).concat(linhaCasa !== undefined && Number.isFinite(linhaCasa) ? [linhaCasa] : []))].sort((a, b) => a - b)
    .map((linha) => { const mais = chanceMaisNBA(pontos, desvio, linha); return { linha, mais, menos: Number.isInteger(linha) ? Math.round(normal((linha - 0.5 - pontos) / desvio) * 1000) / 10 : Math.round((100 - mais) * 10) / 10 }; });
}

/** Chance de passar de uma linha (x,5 ou inteira; inteira: só "mais" estrito, o empate fica de fora). */
export function chanceMaisNBA(total: number, desvio: number, linha: number) {
  const corte = Number.isInteger(linha) ? linha + 0.5 : linha;
  return Math.round((1 - normal((corte - total) / desvio)) * 1000) / 10;
}

/**
 * Pontos esperados pelo ritmo e pela eficiência: posses = ritmo de um × ritmo do outro ÷ ritmo da liga; pontos de
 * cada lado = posses × ataque dele × defesa do adversário ÷ média da liga ÷ 100 (± metade da vantagem de casa),
 * menos os pontos perdidos pelos desfalques (`perdas`); desvio = média
 * entre (maior − menor total) ÷ 4 e o desvio real dos totais dos dois times, entre 14 e 24 (18 sem dados).
 */
export function projecaoJogoNBA(casa: PontuacaoTimeNBA, fora: PontuacaoTimeNBA, liga: PontuacaoTimeNBA[], linhaCasa?: number, linhaTimeCasa?: number, linhaTimeFora?: number,
  perdas?: { casa?: number; fora?: number }): ProjecaoJogoNBA | null {
  const ec = casa.estilo, ef = fora.estilo;
  if (!ec || !ef || casa.sofridos === undefined || fora.sofridos === undefined) return null;
  const defesa = (t: PontuacaoTimeNBA) => (t.sofridos! / t.estilo!.posses) * 100;
  const comDados = liga.filter((t) => t.estilo && t.estilo.posses > 0 && t.sofridos !== undefined);
  const mediaLiga = comDados.length ? comDados.reduce((s, t) => s + t.estilo!.pontos100, 0) / comDados.length : 114;
  // Ritmo: o de cada time em relação à liga se multiplica (dois times rápidos aceleram o jogo mais que a média simples).
  const ritmoLiga = comDados.length ? comDados.reduce((s, t) => s + t.estilo!.posses, 0) / comDados.length : (ec.posses + ef.posses) / 2;
  const posses = ec.posses * ef.posses / ritmoLiga;
  const perdaCasa = Math.max(0, perdas?.casa ?? 0), perdaFora = Math.max(0, perdas?.fora ?? 0);
  const pontosCasa = posses * ec.pontos100 * defesa(fora) / mediaLiga / 100 + VANTAGEM_CASA_NBA / 2 - perdaCasa;
  const pontosFora = posses * ef.pontos100 * defesa(casa) / mediaLiga / 100 - VANTAGEM_CASA_NBA / 2 - perdaFora;
  const ataques = comDados.map((t) => t.estilo!.pontos100), defesas = comDados.map(defesa);
  // Defesa "alta" = cede poucos pontos.
  const ad = (t: PontuacaoTimeNBA): AtaqueDefesaNBA => ({ ataque: Math.round(t.estilo!.pontos100 * 10) / 10, nivelAtaque: nivelNaLiga(t.estilo!.pontos100, ataques),
    defesa: Math.round(defesa(t) * 10) / 10, nivelDefesa: nivelNaLiga(-defesa(t), defesas.map((x) => -x)) });
  const total = pontosCasa + pontosFora;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const faixa = [casa, fora].flatMap((t) => (t.totais && t.jogos >= 5 ? [(t.totais.maior - t.totais.menor) / 4] : []));
  const real = [casa, fora].flatMap((t) => (t.totais && t.jogos >= 5 ? [t.totais.desvio] : []));
  const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : DESVIO_PADRAO_TOTAL_NBA);
  const desvioFaixa = media(faixa), desvioReal = media(real);
  const desvio = Math.min(24, Math.max(14, (desvioFaixa + desvioReal) / 2));
  const base = Math.round(total) + 0.5;
  const linhas = [...new Set([-12, -8, -4, 0, 4, 8, 12].map((d) => base + d).concat(linhaCasa !== undefined && Number.isFinite(linhaCasa) ? [linhaCasa] : []))].sort((a, b) => a - b)
    .map((linha) => { const mais = chanceMaisNBA(total, desvio, linha); return { linha, mais, menos: r1(Number.isInteger(linha) ? (normal((linha - 0.5 - total) / desvio) * 100) : 100 - mais) }; });
  const dc = desvioTimeNBA(casa), df = desvioTimeNBA(fora);
  return { posses: r1(posses), pontosCasa: r1(pontosCasa), pontosFora: r1(pontosFora), total: r1(total), desvio: r1(desvio), desvioFaixa: r1(desvioFaixa), desvioReal: r1(desvioReal), linhas,
    casa: { pontos: r1(pontosCasa), desvio: r1(dc), linhas: linhasTimeNBA(pontosCasa, dc, linhaTimeCasa) },
    fora: { pontos: r1(pontosFora), desvio: r1(df), linhas: linhasTimeNBA(pontosFora, df, linhaTimeFora) },
    ritmoLiga: r1(ritmoLiga), ataqueDefesa: { casa: ad(casa), fora: ad(fora) }, perdaCasa: r1(perdaCasa), perdaFora: r1(perdaFora) };
}

// ---------- Acerto da calculadora (pedido do usuário) ----------
/** Palpite da calculadora guardado antes do jogo: total esperado e o lado indicado na linha principal da 99play. */
export type PalpiteCalculadoraNBA = { id: string; data: string; hora: string; jogo: string; esperado: number; desvio: number;
  /** De onde vem o `esperado`: "aprendida" = conta que aprende com as temporadas (desde 16/12/2026); sem = conta normal. */
  base?: "aprendida";
  /** Total pela conta normal (ritmo + eficiência + desfalques); antes de 16/12/2026 era o próprio `esperado`. */
  normal?: number;
  linha?: number; lado?: "mais" | "menos"; chance?: number; odd?: number;
  /** Chance de mais e de menos na linha principal. */
  chanceMais?: number; chanceMenos?: number;
  /** Entre as linhas da 99play (principal e alternativas) com odd 1,40+, a de maior chance de cada lado. */
  melhorMais?: LinhaChance; melhorMenos?: LinhaChance;
  /** Pontos tirados de cada time pelos desfalques e quem são (desde 12/12/2026). */
  desfalques?: { casa: number; fora: number; nomes: string[] };
  /** Pontos esperados de cada time pela conta normal (desde 15/12/2026). */
  pontosCasa?: number; pontosFora?: number;
  /** Teste A/B (15/12/2026): a mesma conta com a fase recente (últimos 10 jogos). */
  recente?: { esperado: number; casa: number; fora: number };
  /** Teste (15/12/2026): versão completa (casa/fora, cansaço, confronto direto e movimento da linha), refeita até o jogo começar. */
  completa?: { esperado: number; casa: number; fora: number; ajustes: AjusteCalcNBA[] };
  /** Primeira linha principal da 99play vista para o jogo (base do movimento da linha). */
  linhaAbertura?: number;
  /** Teste (16/12/2026): total pela conta que aprende com os jogos já conferidos (`modeloAprendidoNBA`). */
  aprendida?: { esperado: number; jogos: number };
  /** IA da calculadora (16/12/2026): total dela, o lado e a linha escolhidos, a odd, a confiança e o motivo. Gerada uma vez antes do jogo. */
  ia?: IACalculadoraNBA };
export type IACalculadoraNBA = { total: number; lado: "mais" | "menos"; linha: number; odd?: number; confianca: "alta" | "media" | "baixa"; motivo: string; geradoEm: string };
export type LinhaChance = { linha: number; chance: number; odd: number };
export const ODD_MIN_MELHOR_LINHA = 1.4;

/** A linha de maior chance de cada lado, só com odd 1,40 ou mais (abaixo disso a odd não paga o risco). */
export function melhoresLinhas(esperado: number, desvio: number, linhas: { linha: number; mais: number; menos: number }[]) {
  let melhorMais: LinhaChance | undefined, melhorMenos: LinhaChance | undefined;
  for (const l of linhas) {
    if (Number.isInteger(l.linha)) continue;
    const mais = chanceMaisNBA(esperado, desvio, l.linha), menos = Math.round((100 - mais) * 10) / 10;
    if (l.mais >= ODD_MIN_MELHOR_LINHA && (!melhorMais || mais > melhorMais.chance)) melhorMais = { linha: l.linha, chance: mais, odd: l.mais };
    if (l.menos >= ODD_MIN_MELHOR_LINHA && (!melhorMenos || menos > melhorMenos.chance)) melhorMenos = { linha: l.linha, chance: menos, odd: l.menos };
  }
  return { ...(melhorMais ? { melhorMais } : {}), ...(melhorMenos ? { melhorMenos } : {}) };
}
export type PalpiteCalculadoraConferido = PalpiteCalculadoraNBA & { total?: number; ok?: boolean; devolucao?: boolean;
  /** Resultado do lado escolhido pela IA (null = devolução). */
  iaOk?: boolean | null;
  /** Pontos finais de cada time (para comparar os pontos por time das duas versões). */
  pontosFinais?: { casa: number; fora: number } };

/** Lado indicado: o de maior chance na linha da casa, com a odd desse lado. */
export function palpiteCalculadora(base: Omit<PalpiteCalculadoraNBA, "linha" | "lado" | "chance" | "odd" | "chanceMais" | "chanceMenos" | "melhorMais" | "melhorMenos">,
  linha?: { linha: number; mais: number; menos: number }, variacoes: { linha: number; mais: number; menos: number }[] = []): PalpiteCalculadoraNBA {
  if (!linha) return base;
  const mais = chanceMaisNBA(base.esperado, base.desvio, linha.linha), menos = Math.round((100 - mais) * 10) / 10;
  const lado = mais >= 50 ? "mais" : "menos";
  return { ...base, linha: linha.linha, lado, chance: lado === "mais" ? mais : menos, odd: lado === "mais" ? linha.mais : linha.menos,
    chanceMais: mais, chanceMenos: menos, ...melhoresLinhas(base.esperado, base.desvio, [linha, ...variacoes]) };
}

export function conferirCalculadora(p: PalpiteCalculadoraNBA, total: number): PalpiteCalculadoraConferido {
  const iaOk = p.ia ? (total === p.ia.linha ? null : p.ia.lado === "mais" ? total > p.ia.linha : total < p.ia.linha) : undefined;
  const r = conferirLado(p, total);
  return iaOk === undefined ? r : { ...r, iaOk };
}
function conferirLado(p: PalpiteCalculadoraNBA, total: number): PalpiteCalculadoraConferido {
  if (p.linha === undefined || !p.lado) return { ...p, total };
  if (total === p.linha) return { ...p, total, devolucao: true };
  return { ...p, total, ok: p.lado === "mais" ? total > p.linha : total < p.linha };
}

/**
 * Estatísticas da calculadora: erro médio do total esperado (pontos), quantos jogos ficaram dentro de ±1 desvio,
 * e o lado indicado na linha da casa — acerto × chance prometida, lucro/ROI com 1 unidade, e só os de chance 60%+.
 */
export function resumoCalculadora(lista: PalpiteCalculadoraConferido[]) {
  const comTotal = lista.filter((p) => p.total !== undefined);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const erro = comTotal.length ? r1(comTotal.reduce((s, p) => s + Math.abs(p.total! - p.esperado), 0) / comTotal.length) : null;
  const dentro = comTotal.filter((p) => Math.abs(p.total! - p.esperado) <= p.desvio).length;
  const lado = (min: number) => {
    const xs = comTotal.filter((p) => p.ok !== undefined && (p.chance ?? 0) >= min);
    const acertos = xs.filter((p) => p.ok).length;
    const comOdd = xs.filter((p) => p.odd && p.odd > 1);
    const lucro = Math.round(comOdd.reduce((s, p) => s + (p.ok ? p.odd! - 1 : -1), 0) * 100) / 100;
    return { palpites: xs.length, acertos, acerto: xs.length ? r1(acertos / xs.length * 100) : null, chanceMedia: xs.length ? r1(xs.reduce((s, p) => s + p.chance!, 0) / xs.length) : null,
      lucro, roi: comOdd.length ? r1(lucro / comOdd.length * 100) : null };
  };
  return { jogos: comTotal.length, erroMedio: erro, dentroDesvio: comTotal.length ? r1(dentro / comTotal.length * 100) : null,
    todos: lado(0), chance60: lado(60), pendentes: lista.length - comTotal.length, comparacao: compararVersoesCalculadora(comTotal) };
}

/**
 * Teste A/B: só os jogos que têm as duas versões guardadas. Erro médio do total e dos pontos de cada time (em pontos)
 * na conta normal e na com fase recente, e em quantos jogos a fase recente chegou mais perto do total.
 */
export function compararVersoesCalculadora(lista: PalpiteCalculadoraConferido[]) {
  const xs = lista.filter((p) => p.total !== undefined && p.recente);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const media = (v: number[]) => (v.length ? r1(v.reduce((s, x) => s + x, 0) / v.length) : null);
  const times = xs.filter((p) => p.pontosFinais && p.pontosCasa !== undefined && p.pontosFora !== undefined);
  return {
    jogos: xs.length,
    erroTotalNormal: media(xs.map((p) => Math.abs(p.total! - (p.normal ?? p.esperado)))),
    erroTotalRecente: media(xs.map((p) => Math.abs(p.total! - p.recente!.esperado))),
    recenteMaisPerto: xs.filter((p) => Math.abs(p.total! - p.recente!.esperado) < Math.abs(p.total! - (p.normal ?? p.esperado))).length,
    jogosTimes: times.length,
    erroTimeNormal: media(times.flatMap((p) => [Math.abs(p.pontosFinais!.casa - p.pontosCasa!), Math.abs(p.pontosFinais!.fora - p.pontosFora!)])),
    erroTimeRecente: media(times.flatMap((p) => [Math.abs(p.pontosFinais!.casa - p.recente!.casa), Math.abs(p.pontosFinais!.fora - p.recente!.fora)])),
    ...compararCompleta(lista),
    ...compararIA(lista),
  };
}

/** Versão completa × normal (só jogos com as duas): erro médio do total e em quantos a completa chegou mais perto. */
export function compararCompleta(lista: PalpiteCalculadoraConferido[]) {
  const xs = lista.filter((p) => p.total !== undefined && p.completa);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const media = (v: number[]) => (v.length ? r1(v.reduce((s, x) => s + x, 0) / v.length) : null);
  return {
    jogosCompleta: xs.length,
    erroTotalNormalC: media(xs.map((p) => Math.abs(p.total! - (p.normal ?? p.esperado)))),
    erroTotalCompleta: media(xs.map((p) => Math.abs(p.total! - p.completa!.esperado))),
    completaMaisPerto: xs.filter((p) => Math.abs(p.total! - p.completa!.esperado) < Math.abs(p.total! - (p.normal ?? p.esperado))).length,
  };
}

// ---------- Conta que aprende e IA da calculadora (pedido do usuário em 16/12/2026) ----------
/**
 * Regressão "ridge" sobre o erro da conta normal (total real − esperado), com o que cada versão disse a mais:
 * erro ≈ a + b·(fase recente − normal) + c·(completa − normal) + d·(linha da casa − normal).
 * Os pesos começam em zero (= conta normal) e só se afastam quando os jogos conferidos mostram um padrão; cada peso é
 * puxado para zero com força de 15 jogos × a variância daquele dado. Variação aprendida = erro quadrático médio do
 * modelo, misturado com 18 na proporção n/(n+20).
 */
export type ModeloCalculadoraNBA = { pesos: [number, number, number, number]; jogos: number; desvio: number; erroNormal: number | null; erroModelo: number | null; geradoEm: string };
const caracteristicas = (p: { esperado: number; recente?: { esperado: number }; completa?: { esperado: number }; linha?: number }): [number, number, number, number] =>
  [1, p.recente ? p.recente.esperado - p.esperado : 0, p.completa ? p.completa.esperado - p.esperado : 0, p.linha !== undefined ? p.linha - p.esperado : 0];

function resolver(a: number[][], b: number[]): number[] {
  const n = b.length, m = a.map((l, i) => [...l, b[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[piv]![c]!)) piv = r;
    [m[c], m[piv]] = [m[piv]!, m[c]!];
    const d = m[c]![c]!; if (Math.abs(d) < 1e-12) continue;
    for (let r = 0; r < n; r++) if (r !== c) { const f = m[r]![c]! / d; for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!; }
  }
  return m.map((l, i) => (Math.abs(l[i]!) < 1e-12 ? 0 : l[n]! / l[i]!));
}

export function modeloAprendidoNBA(lista: PalpiteCalculadoraConferido[]): ModeloCalculadoraNBA {
  const xs = lista.filter((p) => p.total !== undefined);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const X = xs.map((p) => caracteristicas(p)), y = xs.map((p) => p.total! - p.esperado);
  const k = 4;
  const variancia = (j: number) => (j === 0 ? 1 : Math.max(1, X.reduce((s, x) => s + x[j]! ** 2, 0) / Math.max(1, X.length)));
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((s, x) => s + x[i]! * x[j]!, 0) + (i === j ? 15 * variancia(i) : 0)));
  const B = Array.from({ length: k }, (_, i) => X.reduce((s, x, n) => s + x[i]! * y[n]!, 0));
  const w = xs.length ? resolver(A, B) : [0, 0, 0, 0];
  const prever = (x: number[]) => x.reduce((s, v, i) => s + v * w[i]!, 0);
  const rmse = xs.length ? Math.sqrt(y.reduce((s, v, n) => s + (v - prever(X[n]!)) ** 2, 0) / xs.length) : 18;
  const n = xs.length;
  const media = (v: number[]) => (v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length * 10) / 10 : null);
  return { pesos: w.map(r2) as [number, number, number, number], jogos: n, desvio: Math.round((rmse * n / (n + 20) + 18 * 20 / (n + 20)) * 10) / 10,
    erroNormal: media(y.map(Math.abs)), erroModelo: media(y.map((v, i) => Math.abs(v - prever(X[i]!)))), geradoEm: new Date().toISOString() };
}

export function preverAprendida(m: ModeloCalculadoraNBA, p: Parameters<typeof caracteristicas>[0]): number {
  const x = caracteristicas(p);
  return Math.round((p.esperado + x.reduce((s, v, i) => s + v * m.pesos[i]!, 0)) * 10) / 10;
}

/** Lê a resposta da IA: JSON com total, lado, linha (uma das linhas mandadas), confiança e motivo. */
export function lerIACalculadora(texto: string, linhas: { linha: number; mais: number; menos: number }[]): Omit<IACalculadoraNBA, "geradoEm"> | null {
  const ini = texto.indexOf("{"), fim = texto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return null;
  let j: { total?: unknown; linha?: unknown; lado?: unknown; confianca?: unknown; motivo?: unknown };
  try { j = JSON.parse(texto.slice(ini, fim + 1)); } catch { return null; }
  const total = Number(j.total), linha = Number(String(j.linha ?? "").replace(",", "."));
  const lado = j.lado === "mais" || j.lado === "menos" ? j.lado : null;
  const l = linhas.find((x) => x.linha === linha);
  if (!Number.isFinite(total) || total < 150 || total > 320 || !lado || !l) return null;
  const confianca = j.confianca === "alta" || j.confianca === "baixa" ? j.confianca : "media";
  return { total: Math.round(total * 10) / 10, lado, linha, odd: lado === "mais" ? l.mais : l.menos, confianca, motivo: String(j.motivo ?? "").slice(0, 300) };
}

/** IA e conta que aprende × conta normal: erro do total e, da IA, acerto e lucro do lado escolhido (1 unidade, odd guardada). */
export function compararIA(lista: PalpiteCalculadoraConferido[]) {
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const media = (v: number[]) => (v.length ? r1(v.reduce((s, x) => s + x, 0) / v.length) : null);
  const ia = lista.filter((p) => p.total !== undefined && p.ia);
  const lados = ia.filter((p) => p.iaOk === true || p.iaOk === false);
  const lucro = Math.round(lados.reduce((s, p) => s + (p.iaOk ? (p.ia!.odd ?? 1.87) - 1 : -1), 0) * 100) / 100;
  const ap = lista.filter((p) => p.total !== undefined && p.aprendida);
  return {
    jogosIA: ia.length, erroTotalIA: media(ia.map((p) => Math.abs(p.total! - p.ia!.total))), erroTotalNormalIA: media(ia.map((p) => Math.abs(p.total! - (p.normal ?? p.esperado)))),
    ladosIA: lados.length, acertosIA: lados.filter((p) => p.iaOk).length, lucroIA: lucro, roiIA: lados.length ? r1(lucro / lados.length * 100) : null,
    jogosAprendida: ap.length, erroTotalAprendida: media(ap.map((p) => Math.abs(p.total! - p.aprendida!.esperado))), erroTotalNormalAprendida: media(ap.map((p) => Math.abs(p.total! - (p.normal ?? p.esperado)))),
  };
}

/**
 * Leva a projeção da calculadora ao total da conta que aprende (16/12/2026: a conta normal prevê pontos a menos):
 * os pontos de cada time são escalados na mesma proporção, a variação do total passa a ser a real do teste e as
 * chances da tabela de linhas são refeitas.
 */
export function corrigirProjecaoNBA(p: ProjecaoJogoNBA, total: number, desvio: number): ProjecaoJogoNBA {
  if (!(p.total > 0) || !(total > 0)) return p;
  const f = total / p.total;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const pc = p.pontosCasa * f, pf = p.pontosFora * f;
  return { ...p, total: r1(total), desvio: r1(desvio), pontosCasa: r1(pc), pontosFora: r1(pf),
    linhas: p.linhas.map((l) => { const mais = chanceMaisNBA(total, desvio, l.linha); return { ...l, mais, menos: Math.round((100 - mais) * 10) / 10 }; }),
    casa: { ...p.casa, pontos: r1(pc), linhas: linhasTimeNBA(pc, p.casa.desvio) }, fora: { ...p.fora, pontos: r1(pf), linhas: linhasTimeNBA(pf, p.fora.desvio) } };
}
