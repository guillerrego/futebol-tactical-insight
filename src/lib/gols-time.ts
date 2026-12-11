// "Mais e menos gols de cada time" (pedido do usuário): para cada time, a linha de "mais" e a de "menos" gols com
// maior possibilidade que ainda valha alguma coisa. Regras puras, sem rede.

export type LinhaGols = { linha: number; mais: number; menos: number };
export type EscolhaGols = { linha: number; chance: number };
/** Corte para a linha "útil": a mais alta de "mais" e a mais baixa de "menos" com pelo menos esta chance. */
export const CHANCE_MIN_GOLS_TIME = 70;

/**
 * Mais: a linha mais alta com chance ≥ 70% (ex.: "Mais de 1,5" a 72% vale mais que "Mais de 0,5" a 92%); sem
 * nenhuma, a de maior chance. Menos: a linha mais baixa com chance ≥ 70%; sem nenhuma, a de maior chance.
 */
export function melhorMaisMenosTime(linhas: LinhaGols[]): { mais?: EscolhaGols; menos?: EscolhaGols } {
  if (!linhas.length) return {};
  const ord = [...linhas].sort((a, b) => a.linha - b.linha);
  const maisOk = ord.filter((l) => l.mais >= CHANCE_MIN_GOLS_TIME);
  const menosOk = ord.filter((l) => l.menos >= CHANCE_MIN_GOLS_TIME);
  const mais = maisOk.length ? maisOk[maisOk.length - 1]! : ord.reduce((a, b) => (b.mais > a.mais ? b : a));
  const menos = menosOk.length ? menosOk[0]! : ord.reduce((a, b) => (b.menos > a.menos ? b : a));
  return { mais: { linha: mais.linha, chance: mais.mais }, menos: { linha: menos.linha, chance: menos.menos } };
}
