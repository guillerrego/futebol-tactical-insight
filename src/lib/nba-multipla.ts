// Múltipla do dia da NBA: pernas de jogadores com 80% ou mais e odd total estimada entre 1,45 e 1,85.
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
  /** A odd é a real da Velvet Spin (16/12/2026); sem isso, é estimada pela chance. */
  oddVelvet?: boolean;
};
export type MultiplaNBA = { data: string; criadaEm: string; pernas: PernaMultiplaNBA[]; chance: number; oddJusta: number; oddEstimada: number;
  /** Montada já procurando as odds reais da Velvet (16/12/2026). */
  velvet?: boolean };
export type PernaConferidaNBA = PernaMultiplaNBA & { valor?: number; ok?: boolean; devolucao?: boolean };
export type MultiplaConferidaNBA = Omit<MultiplaNBA, "pernas"> & { pernas: PernaConferidaNBA[]; id: string; ok?: boolean; devolucao?: boolean };

const duas = (n: number) => Math.round(n * 100) / 100;
export const oddJustaNBA = (prob: number) => duas(100 / prob);
export const oddEstimadaNBA = (prob: number) => Math.max(1.01, duas((100 / prob) * MARGEM_CASA_NBA));

/** Faixa da odd estimada da múltipla do dia (pedido do usuário). */
export const ODD_MIN_MULTIPLA_NBA = 1.45, ODD_MAX_MULTIPLA_NBA = 1.85;
const MAX_PERNAS_FAIXA = 8;

/**
 * Junta pernas de jogadores (80%+, sem dúvida, um mercado por jogador) até a odd estimada ficar entre 1,45 e 1,85,
 * com a maior chance de acertar tudo (busca em feixe). Só uma perna por jogo — nunca 2 jogadores do mesmo jogo
 * (pedido do usuário em 12/12/2026). Sem combinação na faixa, devolve sem pernas.
 */
export function montarMultiplaNBA(jogos: { jogo: JogoMultiplaNBA; mercados: MercadoJogadorNBA[] }[], data: string, agora = Date.now(),
  oddReal?: (eventoId: string, m: MercadoJogadorNBA) => number | undefined): MultiplaNBA {
  const candidatas: PernaMultiplaNBA[] = [];
  for (const { jogo, mercados } of jogos) {
    if (!(Date.parse(jogo.hora) > agora)) continue;
    const porJogador = new Map<string, MercadoJogadorNBA>();
    for (const m of mercados.filter((x) => !x.duvida).sort((a, b) => b.prob - a.prob || b.linha - a.linha)) if (!porJogador.has(m.jogadorId)) porJogador.set(m.jogadorId, m);
    for (const m of [...porJogador.values()].slice(0, 4)) {
      const real = oddReal?.(jogo.id, m);
      candidatas.push({ eventoId: jogo.id, hora: jogo.hora, jogo: `${jogo.fora} @ ${jogo.casa}`, jogadorId: m.jogadorId, jogador: m.jogador,
        time: m.time, estat: m.estat, linha: m.linha, nome: m.nome, prob: m.prob, oddJusta: oddJustaNBA(m.prob), oddEstimada: real ?? oddEstimadaNBA(m.prob), ...(real ? { oddVelvet: true } : {}) });
    }
  }
  candidatas.sort((a, b) => b.prob - a.prob || a.hora.localeCompare(b.hora));
  const pernas = (buscarFaixaNBA(candidatas, 1) ?? []).sort((a, b) => a.hora.localeCompare(b.hora));
  return resumirMultiplaNBA(pernas, data, new Date(agora).toISOString());
}

function buscarFaixaNBA(cands: PernaMultiplaNBA[], porJogo: number): PernaMultiplaNBA[] | null {
  type Estado = { pernas: PernaMultiplaNBA[]; odd: number; chance: number; ultimo: number };
  let feixe: Estado[] = [{ pernas: [], odd: 1, chance: 1, ultimo: -1 }];
  let melhor: Estado | null = null;
  for (let n = 0; n < MAX_PERNAS_FAIXA && feixe.length; n++) {
    const prox: Estado[] = [];
    for (const e of feixe) for (let i = e.ultimo + 1; i < cands.length; i++) {
      const c = cands[i]!;
      if (e.pernas.some((p) => p.jogadorId === c.jogadorId) || e.pernas.filter((p) => p.eventoId === c.eventoId).length >= porJogo) continue;
      const novo = { pernas: [...e.pernas, c], odd: e.odd * c.oddEstimada, chance: e.chance * c.prob / 100, ultimo: i };
      if (duas(novo.odd) > ODD_MAX_MULTIPLA_NBA) continue;
      if (duas(novo.odd) >= ODD_MIN_MULTIPLA_NBA) { if (novo.pernas.length >= 2 && (!melhor || novo.chance > melhor.chance + 1e-9)) melhor = novo; continue; }
      prox.push(novo);
    }
    feixe = prox.sort((a, b) => b.chance * Math.log(b.odd + 1e-9) - a.chance * Math.log(a.odd + 1e-9)).slice(0, 300);
  }
  return melhor ? melhor.pernas : null;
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
