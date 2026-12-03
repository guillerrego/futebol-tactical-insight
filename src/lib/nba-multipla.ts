// Múltipla do dia da NBA: 3 ou 4 pernas de jogadores com 80% ou mais, uma por jogo.
// Regras puras, sem rede. A odd é estimada pela probabilidade (não temos as odds de jogadores da casa).
import { valorEstatNBA, type BoxscoreCompactoNBA, type MercadoJogadorNBA } from "./nba-jogadores";

/** Margem típica da casa por perna: a odd paga costuma ser ~7% menor que a odd justa. */
export const MARGEM_CASA_NBA = 0.93;
export const MAX_PERNAS_NBA = 4;
export const MIN_PERNAS_NBA = 3;
/** Com 4 pernas a chance total não deve cair abaixo disso; senão fica em 3. */
export const CHANCE_MIN_MULTIPLA_NBA = 0.45;

export type JogoMultiplaNBA = { id: string; hora: string; casa: string; fora: string };
export type PernaMultiplaNBA = {
  eventoId: string; hora: string; jogo: string; jogadorId: string; jogador: string; time: string;
  estat: MercadoJogadorNBA["estat"]; linha: number; nome: string; prob: number; oddJusta: number; oddEstimada: number;
};
export type MultiplaNBA = { data: string; criadaEm: string; pernas: PernaMultiplaNBA[]; chance: number; oddJusta: number; oddEstimada: number };
export type PernaConferidaNBA = PernaMultiplaNBA & { valor?: number; ok?: boolean; devolucao?: boolean };
export type MultiplaConferidaNBA = MultiplaNBA & { pernas: PernaConferidaNBA[]; id: string; ok?: boolean; devolucao?: boolean };

const duas = (n: number) => Math.round(n * 100) / 100;
export const oddJustaNBA = (prob: number) => duas(100 / prob);
export const oddEstimadaNBA = (prob: number) => Math.max(1.01, duas((100 / prob) * MARGEM_CASA_NBA));

/**
 * Escolhe a melhor perna de cada jogo (maior chance, sem jogadores em dúvida) e junta as melhores,
 * de jogos diferentes: 4 pernas se a chance total ficar em pelo menos 45%, senão 3.
 */
export function montarMultiplaNBA(jogos: { jogo: JogoMultiplaNBA; mercados: MercadoJogadorNBA[] }[], data: string, agora = Date.now()): MultiplaNBA {
  const candidatas: PernaMultiplaNBA[] = [];
  for (const { jogo, mercados } of jogos) {
    if (!(Date.parse(jogo.hora) > agora)) continue;
    const m = mercados.filter((x) => !x.duvida).sort((a, b) => b.prob - a.prob || b.linha - a.linha)[0];
    if (!m) continue;
    candidatas.push({ eventoId: jogo.id, hora: jogo.hora, jogo: `${jogo.fora} @ ${jogo.casa}`, jogadorId: m.jogadorId, jogador: m.jogador,
      time: m.time, estat: m.estat, linha: m.linha, nome: m.nome, prob: m.prob, oddJusta: oddJustaNBA(m.prob), oddEstimada: oddEstimadaNBA(m.prob) });
  }
  candidatas.sort((a, b) => b.prob - a.prob || a.hora.localeCompare(b.hora));
  let pernas = candidatas.slice(0, MAX_PERNAS_NBA);
  if (pernas.length > MIN_PERNAS_NBA && pernas.reduce((c, p) => c * p.prob / 100, 1) < CHANCE_MIN_MULTIPLA_NBA) pernas = pernas.slice(0, MIN_PERNAS_NBA);
  pernas.sort((a, b) => a.hora.localeCompare(b.hora));
  return resumirMultiplaNBA(pernas, data, new Date(agora).toISOString());
}

export function resumirMultiplaNBA(pernas: PernaMultiplaNBA[], data: string, criadaEm: string): MultiplaNBA {
  return {
    data, criadaEm, pernas,
    chance: Math.round(pernas.reduce((c, p) => c * p.prob / 100, 1) * 1000) / 10,
    oddJusta: duas(pernas.reduce((o, p) => o * p.oddJusta, 1)),
    oddEstimada: duas(pernas.reduce((o, p) => o * p.oddEstimada, 1)),
  };
}

/**
 * Confere a múltipla com os boxscores finais. Jogador que não jogou anula a perna (a casa costuma
 * tirá-la da múltipla); a múltipla acerta se todas as outras pernas acertarem.
 */
export function conferirMultiplaNBA(m: MultiplaNBA, box: Map<string, BoxscoreCompactoNBA>): MultiplaConferidaNBA {
  const pernas: PernaConferidaNBA[] = m.pernas.map((p) => {
    const b = box.get(p.eventoId);
    if (!b) return p;
    const l = Object.values(b.times).flat().find((x) => x.id === p.jogadorId)?.linha;
    if (!l) return { ...p, devolucao: true };
    return { ...p, valor: valorEstatNBA(l, p.estat), ok: valorEstatNBA(l, p.estat) >= p.linha };
  });
  const base = { ...m, pernas, id: m.data };
  if (pernas.some((p) => p.ok === false)) return { ...base, ok: false };
  if (pernas.some((p) => p.ok === undefined && !p.devolucao)) return base;
  if (pernas.every((p) => p.devolucao)) return { ...base, devolucao: true };
  return { ...base, ok: true };
}
