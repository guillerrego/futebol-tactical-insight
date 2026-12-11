// Cotações do futebol numa faixa de odd (1,45 a 1,65): aposta num jogo só e dupla com dois jogos.
// Usa os mercados do app com odd real da 99play e a chance já ajustada pela odd da casa.
import { temValor } from "./ev-minimo";
import type { OportunidadeEV } from "./odds-99play";

export const ODD_MIN_COTACAO = 1.45;
export const ODD_MAX_COTACAO = 1.65;
/** Chance ajustada mínima de cada seleção (a mesma régua das oportunidades EV+). */
export const PROB_MIN_COTACAO = 70;

export type DuplaCotacao = { pernas: [OportunidadeEV, OportunidadeEV]; odd: number; prob: number; ev: number };
const naFaixa = (odd: number) => odd >= ODD_MIN_COTACAO - 1e-9 && odd <= ODD_MAX_COTACAO + 1e-9;

/** Jogo único: seleções com odd na faixa, chance alta, uma por jogo, da maior chance para a menor. */
export function cotacoesSimples(cands: OportunidadeEV[], limite = 3): OportunidadeEV[] {
  const vistos = new Set<number>();
  return cands.filter((c) => naFaixa(c.odd) && c.prob >= PROB_MIN_COTACAO && temValor(c.ev))
    .sort((a, b) => b.prob - a.prob || b.ev - a.ev)
    .filter((c) => !vistos.has(c.id) && (vistos.add(c.id), true))
    .slice(0, limite);
}

/**
 * Dupla: duas seleções de jogos diferentes (independentes) cuja odd multiplicada fica na faixa.
 * Escolhe as de maior chance conjunta; cada perna precisa de chance alta e odd acima de 1,10.
 */
export function cotacoesDupla(cands: OportunidadeEV[], limite = 2): DuplaCotacao[] {
  const pernas = cands.filter((c) => c.prob >= PROB_MIN_COTACAO && c.odd >= 1.1 && c.odd < ODD_MIN_COTACAO);
  const duplas: DuplaCotacao[] = [];
  for (let i = 0; i < pernas.length; i++) for (let k = i + 1; k < pernas.length; k++) {
    const a = pernas[i]!, b = pernas[k]!;
    if (a.id === b.id) continue;
    const odd = Math.round(a.odd * b.odd * 100) / 100;
    if (!naFaixa(odd)) continue;
    const prob = Math.round(a.prob * b.prob / 10) / 10;
    const ev = Math.round((prob / 100 * odd - 1) * 100);
    if (!temValor(ev)) continue; // só com valor (EV ≥ 5%, pedido do usuário)
    duplas.push({ pernas: [a, b], odd, prob, ev });
  }
  // As melhores duplas sem repetir jogo entre elas.
  const usados = new Set<number>();
  return duplas.sort((x, y) => y.prob - x.prob || y.odd - x.odd)
    .filter((d) => d.pernas.every((p) => !usados.has(p.id)) && (d.pernas.forEach((p) => usados.add(p.id)), true))
    .slice(0, limite);
}
