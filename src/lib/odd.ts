/** Odd equivalente de uma probabilidade: 90% vira 1,11. */
export const oddDaProb = (prob: number) => (prob > 0 ? (100 / prob).toFixed(2).replace(".", ",") : "—");

/** A odd só é exibida nas probabilidades de 75% ou mais. */
export const PROB_MINIMA_ODD = 75;
export const mostrarOdd = (prob: number) => prob >= PROB_MINIMA_ODD;

/** Texto da odd, vazio quando a probabilidade é baixa demais. */
export const textoOdd = (prob: number) => (mostrarOdd(prob) ? `odd ${oddDaProb(prob)}` : "");
