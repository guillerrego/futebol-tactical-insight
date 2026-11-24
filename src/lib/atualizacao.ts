/** Intervalos de renovação automática das listas (nada de recarregar a página). */
export const INTERVALO_APOSTAS_MS = 30_000;
export const INTERVALO_JOGOS_MS = 30_000;
export const INTERVALO_ESTATISTICAS_MS = 300_000;

/** Renova em segundo plano só quando a aba está visível; sempre ao voltar ou reconectar. */
export const opcoesDeAtualizacao = {
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: "always",
  refetchOnReconnect: "always",
} as const;

/**
 * A lista de jogos só renova sozinha quando a resposta veio do banco (`salvo`).
 * Sem isso, uma data sem jogos guardados chamaria a fonte de estatísticas a cada 30s
 * e estouraria a cota diária de consultas.
 */
export function intervaloDe(jogos: { salvo?: boolean } | null | undefined) {
  return jogos?.salvo ? INTERVALO_JOGOS_MS : false;
}
