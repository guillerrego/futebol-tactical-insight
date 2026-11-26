export function compararOdds(probabilidade: number, texto: string) {
  const oddCasa = Number(texto.trim().replace(",", "."));
  if (!texto.trim() || !Number.isFinite(oddCasa) || oddCasa <= 1 || !Number.isFinite(probabilidade) || probabilidade < 75 || probabilidade > 100) return null;
  const oddEstatistica = 100 / probabilidade;
  const diferenca = oddCasa - oddEstatistica;
  return { oddCasa, oddEstatistica, comparacao: Math.abs(diferenca) < 1e-9 ? "igual" : diferenca > 0 ? "acima" : "abaixo" } as const;
}