/** Strict calendar dates: never let stored or submitted strings select arbitrary provider paths. */
export function dataCalendario(data: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(data) && Number.isFinite(Date.parse(`${data}T00:00:00Z`)) && new Date(`${data}T00:00:00Z`).toISOString().slice(0, 10) === data;
}
export function dataNBAPermitida(data: string, agora = Date.now()): boolean {
  return dataCalendario(data) && Math.abs(Date.parse(`${data}T12:00:00Z`) - agora) <= 8 * 86_400_000;
}
export function dataResultadoNBA(data: string, agora = Date.now()): boolean {
  return dataCalendario(data) && data >= "2020-01-01" && Date.parse(`${data}T00:00:00Z`) <= agora;
}
export const chaveAcessoCLV = (userId: string, chave: string) => `clv-acesso:${userId}:${chave}`;
