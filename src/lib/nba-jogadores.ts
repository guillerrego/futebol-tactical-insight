// Mercados de jogadores da NBA calculados com as estatísticas da temporada (boxscores da ESPN).
// Regras puras, sem rede: o servidor junta os dados e estas funções calculam as chances.

import { resumoNotaNBA } from "./nba-notas";
import { funcaoJogadorNBA, type FuncaoNBA } from "./nba-funcoes";
export type LinhaJogadorNBA = { jogo: string; hora: string; min: number; pts: number; reb: number; ast: number; tres: number;
  /** Nota da partida (Game Score de John Hollinger); só em boxscores guardados a partir de 12/12/2026 (v 2). */
  nota?: number };
/** `v: 2` = já tem a nota de cada jogador; os mais antigos são buscados de novo na ESPN. */
export type BoxscoreCompactoNBA = { id: string; hora: string; times: Record<string, { id: string; nome: string; linha: LinhaJogadorNBA }[]>; nomes?: Record<string, string>; v?: number };
export const VERSAO_BOX_NBA = 2;

/**
 * Game Score (John Hollinger): PTS + 0,4×cestas − 0,7×arremessos − 0,4×(lances livres tentados − convertidos)
 * + 0,7×rebote ofensivo + 0,3×rebote defensivo + roubos + 0,7×assistências + 0,7×tocos − 0,4×faltas − erros.
 * ~10 = jogo médio, 20 = muito bom, 30+ = atuação de estrela.
 */
export function gameScoreNBA(s: { pts: number; fgm: number; fga: number; ftm: number; fta: number; oreb: number; dreb: number; stl: number; ast: number; blk: number; pf: number; tov: number }) {
  const g = s.pts + 0.4 * s.fgm - 0.7 * s.fga - 0.4 * (s.fta - s.ftm) + 0.7 * s.oreb + 0.3 * s.dreb + s.stl + 0.7 * s.ast + 0.7 * s.blk - 0.4 * s.pf - s.tov;
  return Math.round(g * 10) / 10;
}
export type JogadorTemporadaNBA = { id: string; nome: string; timeId: string; time: string; jogos: LinhaJogadorNBA[] };
export type DesfalqueJogadorNBA = { id: string; confirmado: boolean };

export type EstatNBA = "pts" | "reb" | "ast" | "tres" | "pr" | "pa" | "ra" | "pra";
/** Valor da estatística num jogo; as combinadas são a soma (pontos + rebotes etc.). */
export function valorEstatNBA(l: Pick<LinhaJogadorNBA, "pts" | "reb" | "ast" | "tres">, e: EstatNBA): number {
  switch (e) {
    case "pr": return l.pts + l.reb;
    case "pa": return l.pts + l.ast;
    case "ra": return l.reb + l.ast;
    case "pra": return l.pts + l.reb + l.ast;
    default: return l[e];
  }
}
export const ESTATS_NBA: Record<EstatNBA, { nome: string; linhas: number[] }> = {
  pts: { nome: "pontos", linhas: [10, 12, 15, 18, 20, 22, 25, 28, 30, 35] },
  reb: { nome: "rebotes", linhas: [4, 5, 6, 8, 10, 12, 14] },
  ast: { nome: "assistências", linhas: [3, 4, 5, 6, 8, 10, 12] },
  tres: { nome: "cestas de 3", linhas: [1, 2, 3, 4, 5] },
  pr: { nome: "pontos + rebotes", linhas: [15, 18, 20, 22, 25, 28, 30, 32, 35, 40] },
  pa: { nome: "pontos + assistências", linhas: [15, 18, 20, 22, 25, 28, 30, 32, 35, 40] },
  ra: { nome: "rebotes + assistências", linhas: [6, 8, 10, 12, 14, 16, 18] },
  pra: { nome: "pontos + rebotes + assistências", linhas: [20, 22, 25, 28, 30, 32, 35, 38, 40, 45] },
};
/** Chance mínima para um mercado de jogador aparecer. */
export const LIMITE_JOGADOR_NBA = 80;
/** Jogos mínimos do jogador na amostra e tamanho da janela de forma recente. */
export const MIN_JOGOS_JOGADOR_NBA = 8;
export const ULTIMOS_JOGADOR_NBA = 10;

export type MercadoJogadorNBA = {
  jogadorId: string; jogador: string; time: string; estat: EstatNBA; linha: number; nome: string; prob: number;
  temporada: { acertos: number; jogos: number }; ultimos: { acertos: number; jogos: number }; media: number; duvida: boolean;
  /** O que mudou a chance: adversário, jogo seguido, risco de lavada, amostra pela minutagem, nota em alta/baixa. */
  ajustes: string[];
  /** Nota da partida (Game Score): último jogo, média dos últimos 5, temporada e tendência usada no ajuste. */
  nota?: import("./nba-notas").NotaResumoNBA;
  /** Posição e o que o jogador faz de melhor; só entram mercados dessa especialidade (desde 13/12/2026). */
  funcao?: FuncaoNBA;
  /** Gráfico de palitos (16/12/2026, pedido do usuário): valor da estatística nos últimos 10 jogos, do mais antigo ao mais recente. */
  grafico?: { valor: number; hora: string }[];
  /**
   * Comparação: 70% da média ajustada à minutagem esperada (média dos últimos 5 jogos) e quantas vezes
   * o jogador bateu essa linha nos jogos em que teve minutagem parecida.
   */
  setenta: {
    linha: number; prob: number; temporada: { acertos: number; jogos: number }; ultimos: { acertos: number; jogos: number };
    minutos: number; mediaAjustada: number; faixa: [number, number]; amostraPequena: boolean;
  };
};

/** Jogos com minutagem parecida com a esperada: diferença de até 15% (mínimo 4 minutos). */
export function faixaMinutosNBA(esperado: number): [number, number] {
  const folga = Math.max(4, esperado * 0.15);
  return [Math.max(0, Math.round(esperado - folga)), Math.round(esperado + folga)];
}

/** Linha de 70% da média cruzada com a minutagem: produção por minuto na temporada × minutos esperados. */
export function setentaPorMinutagemNBA(jogos: LinhaJogadorNBA[], estat: EstatNBA): MercadoJogadorNBA["setenta"] {
  const minutos = jogos.slice(0, 5).reduce((s, l) => s + l.min, 0) / Math.max(1, Math.min(5, jogos.length));
  const totalMin = jogos.reduce((s, l) => s + l.min, 0);
  const porMinuto = totalMin > 0 ? jogos.reduce((s, l) => s + valorEstatNBA(l, estat), 0) / totalMin : 0;
  const mediaAjustada = porMinuto * minutos;
  const linha = linhaSetentaPorCentoNBA(mediaAjustada);
  const faixa = faixaMinutosNBA(minutos);
  const parecidos = jogos.filter((l) => l.min >= faixa[0] && l.min <= faixa[1]);
  const amostraPequena = parecidos.length < 5;
  const c = chanceJogadorNBA(amostraPequena ? jogos : parecidos, estat, linha);
  return { linha, ...c, minutos: Math.round(minutos * 10) / 10, mediaAjustada: Math.round(mediaAjustada * 10) / 10, faixa, amostraPequena };
}

/** Linha "N+" equivalente a 70% da média (arredondada para cima, mínimo 1). */
export function linhaSetentaPorCentoNBA(media: number): number {
  return Math.max(1, Math.ceil(media * 0.7 - 1e-9));
}

const numero = (v: string | undefined) => { const n = Number.parseFloat(v ?? ""); return Number.isFinite(n) ? n : 0; };

type SummaryESPN = { boxscore?: { players?: { team?: { id?: string; displayName?: string }; statistics?: { names?: string[]; athletes?: { athlete?: { id?: string; displayName?: string }; didNotPlay?: boolean; stats?: string[] }[] }[] }[] } };

/** Extrai do boxscore da ESPN só o que o cálculo usa (minutos, pontos, rebotes, assistências, cestas de 3 e a nota da partida). */
export function compactarBoxscoreNBA(j: unknown, id: string, hora: string): BoxscoreCompactoNBA {
  const times: BoxscoreCompactoNBA["times"] = {};
  const nomes: Record<string, string> = {};
  for (const t of (j as SummaryESPN)?.boxscore?.players ?? []) {
    const timeId = t.team?.id;
    if (!timeId) continue;
    if (t.team?.displayName) nomes[timeId] = t.team.displayName;
    const lista: BoxscoreCompactoNBA["times"][string] = [];
    for (const s of t.statistics ?? []) {
      const n = s.names ?? [];
      const i = (k: string) => n.indexOf(k);
      const [iMin, iPts, iReb, iAst, i3] = [i("MIN"), i("PTS"), i("REB"), i("AST"), i("3PT")];
      const [iFg, iFt, iOreb, iDreb, iStl, iBlk, iTo, iPf] = [i("FG"), i("FT"), i("OREB"), i("DREB"), i("STL"), i("BLK"), i("TO"), i("PF")];
      if (iMin < 0 || iPts < 0) continue;
      for (const a of s.athletes ?? []) {
        const min = numero(a.stats?.[iMin]);
        if (a.didNotPlay || !a.athlete?.id || min <= 0) continue;
        const st = (k: number) => (k >= 0 ? numero(a.stats?.[k]) : 0);
        const par = (k: number) => { const [x, y] = (k >= 0 ? a.stats?.[k] ?? "" : "").split("-"); return [numero(x), numero(y)] as const; };
        const [fgm, fga] = par(iFg), [ftm, fta] = par(iFt);
        const pts = numero(a.stats?.[iPts]), ast = st(iAst);
        const temNota = iFg >= 0 && iFt >= 0 && iOreb >= 0 && iDreb >= 0 && iTo >= 0;
        lista.push({ id: a.athlete.id, nome: a.athlete.displayName ?? "Jogador", linha: {
          jogo: id, hora, min, pts, reb: iReb >= 0 ? numero(a.stats?.[iReb]) : 0,
          ast, tres: i3 >= 0 ? numero(a.stats?.[i3]?.split("-")[0]) : 0,
          ...(temNota ? { nota: gameScoreNBA({ pts, fgm, fga, ftm, fta, oreb: st(iOreb), dreb: st(iDreb), stl: st(iStl), ast, blk: st(iBlk), pf: st(iPf), tov: st(iTo) }) } : {}),
        } });
      }
    }
    times[timeId] = lista;
  }
  return { id, hora, times, ...(Object.keys(nomes).length ? { nomes } : {}), v: VERSAO_BOX_NBA };
}

/** Junta os jogos da temporada de um time por jogador (do jogo mais recente para o mais antigo). */
export function jogadoresDoTime(boxscores: BoxscoreCompactoNBA[], timeId: string, time: string): JogadorTemporadaNBA[] {
  const mapa = new Map<string, JogadorTemporadaNBA>();
  for (const b of [...boxscores].sort((x, y) => y.hora.localeCompare(x.hora))) {
    for (const p of b.times[timeId] ?? []) {
      const j = mapa.get(p.id) ?? { id: p.id, nome: p.nome, timeId, time, jogos: [] };
      j.jogos.push(p.linha);
      mapa.set(p.id, j);
    }
  }
  return [...mapa.values()];
}

/** Chance de o jogador fazer `linha` ou mais: metade temporada, metade últimos 10 jogos, ambas suavizadas. */
export function chanceJogadorNBA(jogos: LinhaJogadorNBA[], estat: EstatNBA, linha: number, fator = 1) {
  // `fator` ajusta cada jogo antigo ao contexto de hoje (adversário, jogo seguido, lavada).
  const bate = (l: LinhaJogadorNBA) => valorEstatNBA(l, estat) * fator >= linha - 1e-9;
  const recentes = jogos.slice(0, ULTIMOS_JOGADOR_NBA);
  const temporada = { acertos: jogos.filter(bate).length, jogos: jogos.length };
  const ultimos = { acertos: recentes.filter(bate).length, jogos: recentes.length };
  // Suavização (acertos + 1) / (jogos + 2): poucos jogos nunca viram 100%.
  const s = (temporada.acertos + 1) / (temporada.jogos + 2);
  const u = (ultimos.acertos + 1) / (ultimos.jogos + 2);
  return { prob: Math.round((s + u) * 50 * 10) / 10, temporada, ultimos };
}

export type ContextoTimeNBA = { fator: Record<EstatNBA, number>; b2b: boolean; lavada: boolean; margem: number };
/** Jogo no dia seguinte a outro (até 30 h depois): produção cai um pouco. */
export const FATOR_B2B_NBA = 0.95;
/** Diferença esperada de 12+ pontos: titulares (28+ min) podem sair cedo. */
export const MARGEM_LAVADA_NBA = 12;
export const FATOR_LAVADA_NBA = 0.94;
const ESTATS = Object.keys(ESTATS_NBA) as EstatNBA[];

/**
 * Contexto do jogo a partir dos boxscores da temporada dos dois times: quanto cada adversário cede de
 * pontos, rebotes, assistências e cestas de 3 em relação à média (suavizado e limitado a ±12%),
 * jogo seguido e risco de lavada pela diferença de saldo de pontos (+2,5 de mando).
 */
export function contextoJogoNBA(boxCasa: BoxscoreCompactoNBA[], boxFora: BoxscoreCompactoNBA[], casaId: string, foraId: string, horaJogo: string): Record<string, ContextoTimeNBA> {
  const total = (b: BoxscoreCompactoNBA, t: string, e: EstatNBA) => (b.times[t] ?? []).reduce((a, p) => a + valorEstatNBA(p.linha, e), 0);
  const outro = (b: BoxscoreCompactoNBA, t: string) => Object.keys(b.times).find((k) => k !== t && (b.times[k]?.length ?? 0) > 0);
  const todos = [...new Map([...boxCasa, ...boxFora].map((b) => [b.id, b])).values()];
  const lados = todos.flatMap((b) => Object.keys(b.times).filter((k) => (b.times[k]?.length ?? 0) > 0).map((k) => ({ b, k })));
  const media = Object.fromEntries(ESTATS.map((e) => [e, lados.length ? lados.reduce((a, { b, k }) => a + total(b, k, e), 0) / lados.length : 0])) as Record<EstatNBA, number>;
  const cede = (t: string, boxes: BoxscoreCompactoNBA[]) => {
    const validos = boxes.filter((b) => outro(b, t));
    const n = validos.length;
    return Object.fromEntries(ESTATS.map((e) => {
      if (!n || !media[e]) return [e, 1];
      const f = validos.reduce((a, b) => a + total(b, outro(b, t) ?? "", e), 0) / n / media[e];
      const suave = 1 + (f - 1) * n / (n + 10);
      return [e, Math.round(Math.min(1.12, Math.max(0.88, suave)) * 1000) / 1000];
    })) as Record<EstatNBA, number>;
  };
  const saldo = (t: string, boxes: BoxscoreCompactoNBA[]) => {
    const validos = boxes.filter((b) => outro(b, t));
    return validos.length ? validos.reduce((a, b) => a + total(b, t, "pts") - total(b, outro(b, t) ?? "", "pts"), 0) / validos.length : 0;
  };
  const inicio = Date.parse(horaJogo);
  const b2b = (boxes: BoxscoreCompactoNBA[]) => boxes.some((b) => { const h = Date.parse(b.hora); return h < inicio && inicio - h <= 30 * 3600_000; });
  const margem = Math.round(((saldo(casaId, boxCasa) - saldo(foraId, boxFora)) / 2 + 2.5) * 10) / 10;
  const lavada = Math.abs(margem) >= MARGEM_LAVADA_NBA;
  return {
    [casaId]: { fator: cede(foraId, boxFora), b2b: b2b(boxCasa), lavada, margem },
    [foraId]: { fator: cede(casaId, boxCasa), b2b: b2b(boxFora), lavada, margem: -margem },
  };
}

/**
 * Amostra e fator do jogador para o jogo de hoje: com 8+ jogos de minutagem parecida com a atual, só eles;
 * fator de jogo seguido e de risco de lavada (titulares, 28+ min). O fator do adversário é por estatística.
 */
export function amostraJogadorNBA(j: JogadorTemporadaNBA, minRecentes: number, ctx: ContextoTimeNBA | undefined) {
  const esperado = j.jogos.slice(0, 5).reduce((s, l) => s + l.min, 0) / Math.min(5, j.jogos.length);
  const faixa = faixaMinutosNBA(esperado);
  const parecidos = j.jogos.filter((l) => l.min >= faixa[0] && l.min <= faixa[1]);
  const porMinutagem = parecidos.length >= MIN_JOGOS_JOGADOR_NBA && parecidos.length < j.jogos.length;
  const titular = minRecentes >= 28;
  const fatorBase = (ctx?.b2b ? FATOR_B2B_NBA : 1) * (ctx?.lavada && titular ? FATOR_LAVADA_NBA : 1);
  return { amostra: porMinutagem ? parecidos : j.jogos, porMinutagem, faixa, fatorBase, titular };
}

/**
 * Mercados de jogador com chance de LIMITE_JOGADOR_NBA% ou mais. Para cada jogador e estatística,
 * fica só a linha mais alta que passa do limite. A chance usa os jogos com minutagem parecida com a atual
 * (quando há jogos suficientes) e cada jogo antigo é ajustado ao adversário, a jogo seguido e a risco de lavada. Ficam de fora: desfalques confirmados, quem tem menos de
 * MIN_JOGOS_JOGADOR_NBA jogos, quem não jogou pelo menos 3 dos últimos 5 jogos do time e quem joga menos de 15 minutos.
 */
export function mercadosJogadoresNBA(
  jogadores: JogadorTemporadaNBA[], desfalques: DesfalqueJogadorNBA[], ultimosJogosDoTime: Record<string, string[]>,
  contexto: Record<string, ContextoTimeNBA> = {}, limite = LIMITE_JOGADOR_NBA,
  /** Posição de cada jogador (elenco da ESPN, já em português). */
  posicoes: Record<string, string> = {},
): MercadoJogadorNBA[] {
  const out: MercadoJogadorNBA[] = [];
  for (const j of jogadores) {
    const d = desfalques.find((x) => x.id === j.id);
    if (d?.confirmado || j.jogos.length < MIN_JOGOS_JOGADOR_NBA) continue;
    const ultimos5 = ultimosJogosDoTime[j.timeId] ?? [];
    const recentes = j.jogos.filter((l) => ultimos5.includes(l.jogo));
    if (recentes.length < 3) continue;
    const minRecentes = recentes.reduce((s, l) => s + l.min, 0) / recentes.length;
    if (minRecentes < 15) continue;
    const ctx = contexto[j.timeId];
    const { amostra, porMinutagem, faixa, fatorBase, titular } = amostraJogadorNBA(j, minRecentes, ctx);
    const nota = resumoNotaNBA(j.jogos);
    // Só os mercados do que o jogador faz de melhor (pedido do usuário).
    const funcao = funcaoJogadorNBA(j.jogos, posicoes[j.id]);
    for (const estat of Object.keys(ESTATS_NBA) as EstatNBA[]) {
      if (funcao && !funcao.estats.includes(estat)) continue;
      const { nome, linhas } = ESTATS_NBA[estat];
      const fatorAdv = ctx?.fator[estat] ?? 1;
      const fator = fatorBase * fatorAdv * (nota?.fator ?? 1);
      const ajustes: string[] = [];
      if (nota && nota.fator !== 1) ajustes.push(`${nota.tendencia === "alta" ? "em alta" : "em baixa"} pela nota (últ. 5: ${String(nota.media5).replace(".", ",")} × temporada ${String(nota.temporada).replace(".", ",")}) ${nota.fator > 1 ? "+" : "−"}${Math.round(Math.abs(nota.fator - 1) * 100)}%`);
      if (Math.abs(fatorAdv - 1) >= 0.03) ajustes.push(`adversário ${fatorAdv > 1 ? "cede" : "segura"} ${fatorAdv > 1 ? "+" : "−"}${Math.round(Math.abs(fatorAdv - 1) * 100)}% de ${nome}`);
      if (ctx?.b2b) ajustes.push("jogo seguido");
      if (ctx?.lavada && titular) ajustes.push(`risco de lavada (diferença esperada ${Math.round(Math.abs(ctx.margem))})`);
      if (porMinutagem) ajustes.push(`só jogos com ${faixa[0]}–${faixa[1]} min`);
      let melhor: MercadoJogadorNBA | undefined;
      for (const linha of linhas) {
        const c = chanceJogadorNBA(amostra, estat, linha, fator);
        if (c.prob < limite) break;
        melhor = { jogadorId: j.id, jogador: j.nome, time: j.time, estat, linha, nome: `${linha}+ ${nome}`, prob: c.prob,
          temporada: c.temporada, ultimos: c.ultimos, media: Math.round(j.jogos.reduce((s, l) => s + valorEstatNBA(l, estat), 0) / j.jogos.length * 10) / 10, duvida: Boolean(d),
          ajustes, setenta: setentaPorMinutagemNBA(j.jogos, estat), ...(nota ? { nota } : {}), ...(funcao ? { funcao } : {}), grafico: graficoJogadorNBA(j.jogos, estat) };
      }
      if (melhor) out.push(melhor);
    }
  }
  return out.sort((a, b) => b.prob - a.prob || b.linha - a.linha);
}

/** Últimos N jogos (padrão 10) da estatística, do mais antigo ao mais recente, para o gráfico de palitos. */
export function graficoJogadorNBA(jogos: LinhaJogadorNBA[], estat: EstatNBA, n = ULTIMOS_JOGADOR_NBA): { valor: number; hora: string }[] {
  return [...jogos].sort((a, b) => a.hora.localeCompare(b.hora)).slice(-n).map((l) => ({ valor: valorEstatNBA(l, estat), hora: l.hora }));
}

/** Palpite de jogador guardado antes do início do jogo, para o histórico de acertos. */
export type PalpiteJogadorNBA = {
  id: string; data: string; hora: string; jogo: string; jogadorId: string; jogador: string; time: string;
  estat: EstatNBA; linha: number; nome: string; prob: number;
};
export type PalpiteJogadorNBAConferido = PalpiteJogadorNBA & { valor?: number; ok?: boolean; devolucao?: boolean };

export const chavePalpiteJogadorNBA = (p: Pick<PalpiteJogadorNBA, "id" | "jogadorId" | "estat">) => `nba-jogador:${p.id}:${p.jogadorId}:${p.estat}`;

export function palpitesJogadoresNBA(mercados: MercadoJogadorNBA[], jogo: { id: string; hora: string; casa: string; fora: string }): PalpiteJogadorNBA[] {
  const data = new Date(Date.parse(jogo.hora) - 3 * 3600_000).toISOString().slice(0, 10);
  return mercados.map((m) => ({ id: jogo.id, data, hora: jogo.hora, jogo: `${jogo.fora} @ ${jogo.casa}`, jogadorId: m.jogadorId,
    jogador: m.jogador, time: m.time, estat: m.estat, linha: m.linha, nome: m.nome, prob: m.prob }));
}

/** Confere com o boxscore final: jogador que não entrou em quadra é devolução (não conta na taxa). */
export function conferirPalpiteJogadorNBA(p: PalpiteJogadorNBA, box: BoxscoreCompactoNBA): PalpiteJogadorNBAConferido {
  const l = Object.values(box.times).flat().find((x) => x.id === p.jogadorId)?.linha;
  if (!l) return { ...p, devolucao: true };
  const valor = valorEstatNBA(l, p.estat);
  return { ...p, valor, ok: valor >= p.linha };
}

/** Agrupa o histórico de jogadores por jogo (data e horário em ordem crescente), com o placar de acertos de cada jogo. */
export function agruparPorJogoNBA<T extends PalpiteJogadorNBAConferido>(lista: T[]) {
  const mapa = new Map<string, { id: string; jogo: string; hora: string; palpites: T[] }>();
  for (const p of lista) {
    const g = mapa.get(p.id) ?? { id: p.id, jogo: p.jogo, hora: p.hora, palpites: [] };
    g.palpites.push(p);
    mapa.set(p.id, g);
  }
  return [...mapa.values()].sort((a, b) => a.hora.localeCompare(b.hora)).map((g) => {
    const conferidos = g.palpites.filter((p) => p.ok !== undefined);
    return { ...g, palpites: [...g.palpites].sort((a, b) => b.prob - a.prob || a.jogador.localeCompare(b.jogador)),
      acertos: conferidos.filter((p) => p.ok).length, conferidos: conferidos.length,
      pendentes: g.palpites.filter((p) => p.ok === undefined && !p.devolucao).length };
  });
}

/**
 * Dia do jogo para o histórico: data de Brasília 6 horas antes do início, para que um jogo que começa depois da
 * meia-noite (ex.: 00:30) fique na noite em que a rodada da NBA aconteceu.
 */
export function diaRodadaNBA(hora: string): string {
  return new Date(Date.parse(hora) - (3 + 6) * 3600_000).toISOString().slice(0, 10);
}

/** Histórico de jogadores por dia (mais recente primeiro); dentro do dia, os jogos em ordem de horário. */
export function agruparPorDiaNBA<T extends PalpiteJogadorNBAConferido>(lista: T[]) {
  const dias = new Map<string, T[]>();
  for (const p of lista) { const d = diaRodadaNBA(p.hora); dias.set(d, [...(dias.get(d) ?? []), p]); }
  return [...dias.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([dia, ps]) => {
    const jogos = agruparPorJogoNBA(ps);
    const acertos = jogos.reduce((s, g) => s + g.acertos, 0), conferidos = jogos.reduce((s, g) => s + g.conferidos, 0);
    return { dia, jogos, palpites: ps.length, acertos, conferidos, pendentes: jogos.reduce((s, g) => s + g.pendentes, 0),
      devolucoes: ps.filter((p) => p.devolucao).length, taxa: conferidos ? Math.round(acertos / conferidos * 1000) / 10 : null };
  });
}
