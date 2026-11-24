import type { SelecaoAposta } from "./apostas";

/** Completa a lista de registro sem alterar os mercados recomendados. */
export function incluirAmbosMarcam(
  opcoes: SelecaoAposta[],
  jogo: Pick<SelecaoAposta, "fixture_id" | "jogo">,
  golsCasa: number | undefined,
  golsFora: number | undefined,
): SelecaoAposta[] {
  if (golsCasa === undefined || golsFora === undefined || !Number.isFinite(golsCasa) || !Number.isFinite(golsFora) || golsCasa < 0 || golsFora < 0) return opcoes;
  const sim = (1 - Math.exp(-golsCasa)) * (1 - Math.exp(-golsFora)) * 100;
  const ambos = [
    { ...jogo, mercado: "Ambos marcam: sim", probabilidade: Math.round(Math.min(sim, 99)) },
    { ...jogo, mercado: "Ambos marcam: não", probabilidade: Math.round(Math.min(100 - sim, 99)) },
  ];
  return [...opcoes, ...ambos.filter((m) => !opcoes.some((o) => o.mercado === m.mercado))];
}