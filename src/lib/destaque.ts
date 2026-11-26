/** Porcentagens acima de 74% (ou seja, 75% ou mais) recebem destaque visual. */
export const PROB_MINIMA_DESTAQUE = 75;

export const destacarProb = (prob: number) => Number.isFinite(prob) && prob >= PROB_MINIMA_DESTAQUE;
