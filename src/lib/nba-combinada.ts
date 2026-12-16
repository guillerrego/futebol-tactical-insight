// Múltipla combinada da NBA: em cada jogo, um jogador + "mais de" ou "menos de" pontos do time dele ou do total do jogo.
// A chance de cada par é a frequência REAL de as duas pernas baterem juntas nos jogos da temporada
// (capta a correlação: quando o jogador vai bem, o time costuma pontuar mais). Regras puras, sem rede.
import {
  amostraJogadorNBA, ESTATS_NBA, valorEstatNBA, ULTIMOS_JOGADOR_NBA,
  type BoxscoreCompactoNBA, type ContextoTimeNBA, type EstatNBA, type JogadorTemporadaNBA, type MercadoJogadorNBA,
} from "./nba-jogadores";
import { oddEstimadaNBA } from "./nba-multipla";

/** Perna de pontos (time ou total) só entra com chance própria de 70% ou mais. */
export const MIN_PERNA_PONTOS_NBA = 70;
/** Na combinada, jogadores entram a partir de 70% (na lista de jogadores e na múltipla simples continua 80%). */
export const LIMITE_JOGADOR_COMBINADA_NBA = 70;
/** Linhas alternativas de pontos (time e total) consideradas até 15 pontos abaixo da principal. */
export const MAX_ABAIXO_NBA = 15;
export const MAX_PARES_NBA = 3;
export const MIN_PARES_NBA = 2;
/** Com 3 pares a chance total não deve cair abaixo disso; senão fica em 2. */
export const CHANCE_MIN_COMBINADA_NBA = 0.3;

export type LinhaPontosNBA = { tipo: "time" | "total"; lado: "mais" | "menos"; linha: number; odd: number };
export type PernaCombinadaNBA =
  | { tipo: "jogador"; jogadorId: string; jogador: string; time: string; estat: EstatNBA; linha: number; nome: string; prob: number; odd: number; oddEstimada: boolean; oddVelvet?: boolean }
  | { tipo: "time" | "total"; lado?: "mais" | "menos"; timeId?: string; time?: string; linha: number; nome: string; prob: number; odd: number; oddEstimada: false };
export type ParCombinadoNBA = { eventoId: string; hora: string; jogo: string; pernas: PernaCombinadaNBA[]; conjunta: number; independente: number; amostra: number; odd: number;
  /** "calculadora" = chance dos pontos vem da calculadora (ritmo, ataque × defesa e desfalques); desde 12/12/2026. */
  fonte?: "calculadora" };
export type MultiplaCombinadaNBA = { data: string; criadaEm: string; pares: ParCombinadoNBA[]; chance: number; chanceIndependente: number; odd: number; fonte?: "calculadora";
  /** Perna de jogador com a odd real da Velvet quando ela tem a linha (16/12/2026). */
  velvet?: boolean };
/** Correlação jogador × pontos medida nos jogos reais, aplicada à chance da calculadora (entre −10% e +15%). */
export const CORRELACAO_MIN_NBA = 0.9, CORRELACAO_MAX_NBA = 1.15;

const duas = (n: number) => Math.round(n * 100) / 100;
const totalDoTime = (b: BoxscoreCompactoNBA, timeId: string) => (b.times[timeId] ?? []).reduce((a, p) => a + p.linha.pts, 0);
const totalDoJogo = (b: BoxscoreCompactoNBA) => Object.values(b.times).flat().reduce((a, p) => a + p.linha.pts, 0);
/** Mesmo peso para a amostra toda e para os últimos 10 jogos, com suavização (k+1)/(n+2). */
const mistura = (bates: boolean[]) => {
  const r = bates.slice(0, ULTIMOS_JOGADOR_NBA);
  const s = (bates.filter(Boolean).length + 1) / (bates.length + 2);
  const u = (r.filter(Boolean).length + 1) / (r.length + 2);
  return Math.round((s + u) * 500) / 10;
};

/**
 * Chances do par jogador + pontos, nos jogos da amostra do jogador (já com minutagem, adversário,
 * jogo seguido e lavada). Os pontos do time levam o fator do adversário em pontos.
 */
export function chanceParNBA(
  m: MercadoJogadorNBA, j: JogadorTemporadaNBA, minRecentes: number, ctx: ContextoTimeNBA | undefined,
  box: Map<string, BoxscoreCompactoNBA>, pontos: LinhaPontosNBA,
) {
  const { amostra, fatorBase } = amostraJogadorNBA(j, minRecentes, ctx);
  const fJog = fatorBase * (ctx?.fator[m.estat] ?? 1);
  const fPts = pontos.tipo === "time" ? (ctx?.b2b ? 0.98 : 1) * (ctx?.fator.pts ?? 1) : 1;
  const jogos = amostra.filter((l) => box.has(l.jogo));
  const jog = jogos.map((l) => valorEstatNBA(l, m.estat) * fJog >= m.linha - 1e-9);
  const pts = jogos.map((l) => {
    const b = box.get(l.jogo);
    if (!b) return false;
    const v = pontos.tipo === "time" ? totalDoTime(b, j.timeId) * fPts : totalDoJogo(b);
    return pontos.lado === "menos" ? v < pontos.linha : v > pontos.linha;
  });
  const juntos = jog.map((x, i) => x && pts[i] === true);
  const pJog = mistura(jog), pPts = mistura(pts);
  return { conjunta: mistura(juntos), jogador: pJog, pontos: pPts, independente: Math.round(pJog * pPts) / 100, amostra: jogos.length };
}

/** O melhor par do jogo: maior chance conjunta, com a perna de pontos de pelo menos 70% sozinha. */
export function melhorParNBA(
  jogo: { id: string; hora: string; casa: string; fora: string },
  candidatos: { m: MercadoJogadorNBA; j: JogadorTemporadaNBA; minRecentes: number; ctx: ContextoTimeNBA | undefined }[],
  linhasPorTime: Record<string, LinhaPontosNBA[] | undefined>, linhasTotal: LinhaPontosNBA[], box: Map<string, BoxscoreCompactoNBA>,
  /** Chance da perna de pontos pela calculadora (pedido do usuário); sem ela, a frequência real nos jogos. */
  chanceCalc?: (pontos: LinhaPontosNBA, timeId: string) => number | null,
): ParCombinadoNBA | null {
  let melhor: ParCombinadoNBA | null = null;
  for (const c of candidatos) {
    if (c.m.duvida) continue;
    for (const pontos of [...(linhasPorTime[c.j.timeId] ?? []), ...linhasTotal]) {
      const r0 = chanceParNBA(c.m, c.j, c.minRecentes, c.ctx, box, pontos);
      if (r0.amostra < 8) continue;
      const calc = chanceCalc?.(pontos, c.j.timeId) ?? null;
      // Com a calculadora: chance dos pontos = a dela; conjunta = jogador × pontos × correlação real do par.
      const r = calc === null ? r0 : (() => {
        const corr = r0.independente > 0 ? Math.min(CORRELACAO_MAX_NBA, Math.max(CORRELACAO_MIN_NBA, r0.conjunta / r0.independente)) : 1;
        const independente = Math.round(r0.jogador * calc) / 100;
        return { ...r0, pontos: calc, independente, conjunta: Math.round(Math.min(r0.jogador, calc, independente * corr) * 10) / 10 };
      })();
      if (r.pontos < MIN_PERNA_PONTOS_NBA) continue;
      const oddJog = oddEstimadaNBA(c.m.prob);
      const pernas: PernaCombinadaNBA[] = [
        { tipo: "jogador", jogadorId: c.m.jogadorId, jogador: c.m.jogador, time: c.m.time, estat: c.m.estat, linha: c.m.linha, nome: `${c.m.jogador}: ${c.m.nome}`, prob: r.jogador, odd: oddJog, oddEstimada: true },
        pontos.tipo === "time"
          ? { tipo: "time", lado: pontos.lado, timeId: c.j.timeId, time: c.j.time, linha: pontos.linha, nome: `${c.j.time}: ${pontos.lado} de ${pontos.linha} pontos`, prob: r.pontos, odd: pontos.odd, oddEstimada: false }
          : { tipo: "total", lado: pontos.lado, linha: pontos.linha, nome: `Total do jogo: ${pontos.lado} de ${pontos.linha} pontos`, prob: r.pontos, odd: pontos.odd, oddEstimada: false },
      ];
      const par: ParCombinadoNBA = { eventoId: jogo.id, hora: jogo.hora, jogo: `${jogo.fora} @ ${jogo.casa}`, pernas, conjunta: r.conjunta, independente: r.independente, amostra: r.amostra, odd: duas(oddJog * pontos.odd),
        ...(calc !== null ? { fonte: "calculadora" as const } : {}) };
      if (!melhor || par.conjunta > melhor.conjunta || (par.conjunta === melhor.conjunta && par.odd > melhor.odd)) melhor = par;
    }
  }
  return melhor;
}

/** Junta os melhores pares de jogos diferentes: 3 se a chance total ficar em 30% ou mais, senão 2. */
export function montarCombinadaNBA(pares: ParCombinadoNBA[], data: string, agora = Date.now()): MultiplaCombinadaNBA {
  const ordem = pares.filter((p) => Date.parse(p.hora) > agora).sort((a, b) => b.conjunta - a.conjunta || b.odd - a.odd);
  let escolhidos = ordem.slice(0, MAX_PARES_NBA);
  if (escolhidos.length > MIN_PARES_NBA && escolhidos.reduce((c, p) => c * p.conjunta / 100, 1) < CHANCE_MIN_COMBINADA_NBA) escolhidos = escolhidos.slice(0, MIN_PARES_NBA);
  escolhidos.sort((a, b) => a.hora.localeCompare(b.hora));
  return {
    data, criadaEm: new Date(agora).toISOString(), pares: escolhidos,
    chance: Math.round(escolhidos.reduce((c, p) => c * p.conjunta / 100, 1) * 1000) / 10,
    chanceIndependente: Math.round(escolhidos.reduce((c, p) => c * p.independente / 100, 1) * 1000) / 10,
    odd: duas(escolhidos.reduce((o, p) => o * p.odd, 1)),
    ...(escolhidos.length && escolhidos.every((p) => p.fonte === "calculadora") ? { fonte: "calculadora" as const } : {}),
  };
}

export type PernaCombinadaConferida = PernaCombinadaNBA & { valor?: number; ok?: boolean; devolucao?: boolean };
export type MultiplaCombinadaConferida = Omit<MultiplaCombinadaNBA, "pares"> & {
  id: string; ok?: boolean; devolucao?: boolean; pares: (Omit<ParCombinadoNBA, "pernas"> & { pernas: PernaCombinadaConferida[] })[];
};

/** Confere com os boxscores finais. Jogador que não jogou anula só a perna dele. */
export function conferirCombinadaNBA(m: MultiplaCombinadaNBA, box: Map<string, BoxscoreCompactoNBA>): MultiplaCombinadaConferida {
  const pares = m.pares.map((par) => {
    const b = box.get(par.eventoId);
    return { ...par, pernas: par.pernas.map((p): PernaCombinadaConferida => {
      if (!b) return p;
      if (p.tipo === "jogador") {
        const l = Object.values(b.times).flat().find((x) => x.id === p.jogadorId)?.linha;
        return l ? { ...p, valor: valorEstatNBA(l, p.estat), ok: valorEstatNBA(l, p.estat) >= p.linha } : { ...p, devolucao: true };
      }
      const valor = p.tipo === "time" ? totalDoTime(b, p.timeId ?? "") : totalDoJogo(b);
      return { ...p, valor, ok: p.lado === "menos" ? valor < p.linha : valor > p.linha };
    }) };
  });
  const pernas = pares.flatMap((p) => p.pernas);
  const base = { ...m, pares, id: m.data };
  if (pernas.some((p) => p.ok === false)) return { ...base, ok: false };
  if (pernas.some((p) => p.ok === undefined && !p.devolucao)) return base;
  if (pernas.every((p) => p.devolucao)) return { ...base, devolucao: true };
  return { ...base, ok: true };
}

export const NOMES_ESTAT_NBA = Object.fromEntries(Object.entries(ESTATS_NBA).map(([k, v]) => [k, v.nome])) as Record<EstatNBA, string>;
