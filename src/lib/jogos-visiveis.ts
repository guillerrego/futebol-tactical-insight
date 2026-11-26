type PartidaNaLista = { status: string; placar: string | null; hora: string };

/** O placar guardado também sinaliza encerramento quando o status do cache está antigo. */
export function jogoVisivel(jogo: PartidaNaLista, agora: number) {
  if (jogo.placar || ["FT", "AET", "PEN", "AWD", "WO", "CANC", "ABD"].includes(jogo.status)) return false;
  const inicio = new Date(jogo.hora).getTime();
  return Number.isFinite(inicio) && agora < inicio + 2 * 3600_000;
}