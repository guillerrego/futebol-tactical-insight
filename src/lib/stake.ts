// Valor sugerido por aposta: 1/4 do critério de Kelly, limitado a 2% da banca. Regras puras.

export const FRACAO_KELLY = 0.25;
export const LIMITE_BANCA = 0.02;

/**
 * Kelly = (chance × odd − 1) / (odd − 1): a fração da banca que maximiza o crescimento se a chance estiver certa.
 * Usamos 1/4 dele (a chance tem erro) e no máximo 2% da banca. Valor em centavos, arredondado para R$ 1.
 * Sem valor (Kelly ≤ 0) o sugerido é zero: não apostar.
 */
export function valorSugerido(bancaCentavos: number, chance: number, odd: number): { centavos: number; kelly: number; fracao: number } | null {
  if (!(bancaCentavos > 0) || !(chance > 0) || !(odd > 1)) return null;
  const kelly = (chance / 100 * odd - 1) / (odd - 1);
  if (kelly <= 0) return { centavos: 0, kelly: Math.round(kelly * 1000) / 10, fracao: 0 };
  const fracao = Math.min(kelly * FRACAO_KELLY, LIMITE_BANCA);
  return { centavos: Math.round(bancaCentavos * fracao / 100) * 100, kelly: Math.round(kelly * 1000) / 10, fracao: Math.round(fracao * 1000) / 10 };
}
