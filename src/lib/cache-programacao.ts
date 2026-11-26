export const PRAZO_PROGRAMACAO_MS = 60 * 60 * 1000;
export function programacaoValida(data: string, hoje: string, atualizadoEm: number, agora: number) {
  return data <= hoje || (Number.isFinite(atualizadoEm) && agora - atualizadoEm < PRAZO_PROGRAMACAO_MS);
}