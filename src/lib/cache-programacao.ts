export const PRAZO_PROGRAMACAO_MS = 60 * 60 * 1000;
/**
 * Datas passadas não mudam. Hoje e datas futuras são renovadas a cada prazo, para pegar
 * odds e desfalques publicados depois da primeira busca e o andamento dos jogos.
 */
export function programacaoValida(data: string, hoje: string, atualizadoEm: number, agora: number) {
  return data < hoje || (Number.isFinite(atualizadoEm) && agora - atualizadoEm < PRAZO_PROGRAMACAO_MS);
}
export const DIAS_PASSADOS_FONTE = 30;
export const DIAS_FUTUROS_FONTE = 7;
/** Server-approved window of dates that may trigger external fixture queries. */
export function dataPermitidaNaFonte(data: string, hoje: string) {
  const dia = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;
  const d = dia(data) - dia(hoje);
  return Number.isFinite(d) && d >= -DIAS_PASSADOS_FONTE && d <= DIAS_FUTUROS_FONTE;
}
