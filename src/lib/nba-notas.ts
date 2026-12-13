import type { JogadorTemporadaNBA } from "./nba-jogadores";

/**
 * "⭐ Nota dos jogadores" (pedido do usuário): Game Score de cada partida (ver `gameScoreNBA`), média dos últimos 5
 * jogos e da temporada, e se o jogador está em alta ou em baixa (últimos 5 pelo menos 3 pontos e 15% acima ou abaixo
 * da temporada). Só jogadores com 20+ minutos de média e 5+ jogos com nota.
 */
export type NotaJogadorNBA = { eventoId: string; jogo: string; hora: string; jogadorId: string; jogador: string; time: string;
  ultima: number; media5: number; temporada: number; ultimas: number[]; jogos: number; minutos: number; tendencia: "alta" | "baixa" | "normal"; duvida: boolean };
export const MIN_MINUTOS_NOTA_NBA = 20, MIN_JOGOS_NOTA_NBA = 5;

const media = (xs: number[]) => Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10;

export function tendenciaNotaNBA(media5: number, temporada: number): NotaJogadorNBA["tendencia"] {
  const d = media5 - temporada, base = Math.max(Math.abs(temporada), 5);
  if (d >= 3 && d / base >= 0.15) return "alta";
  if (d <= -3 && -d / base >= 0.15) return "baixa";
  return "normal";
}

export function notasJogadoresNBA(jogo: { id: string; hora: string; casa: string; fora: string }, jogadores: JogadorTemporadaNBA[], duvidas: Set<string>): NotaJogadorNBA[] {
  const out: NotaJogadorNBA[] = [];
  for (const j of jogadores) {
    const com = j.jogos.filter((g) => g.nota !== undefined && g.min > 0);
    if (com.length < MIN_JOGOS_NOTA_NBA) continue;
    const minutos = media(com.slice(0, 10).map((g) => g.min));
    if (minutos < MIN_MINUTOS_NOTA_NBA) continue;
    const notas = com.map((g) => g.nota!);
    const media5 = media(notas.slice(0, 5)), temporada = media(notas);
    out.push({ eventoId: jogo.id, jogo: `${jogo.fora} @ ${jogo.casa}`, hora: jogo.hora, jogadorId: j.id, jogador: j.nome, time: j.time,
      ultima: notas[0]!, media5, temporada, ultimas: notas.slice(0, 5), jogos: notas.length, minutos, tendencia: tendenciaNotaNBA(media5, temporada), duvida: duvidas.has(j.id) });
  }
  return out.sort((a, b) => b.media5 - a.media5);
}

/** Fator de ajuste máximo da nota nos palpites de jogadores (±5%). */
export const FATOR_NOTA_MAX_NBA = 0.05;
export type NotaResumoNBA = { ultima: number; media5: number; temporada: number; tendencia: NotaJogadorNBA["tendencia"]; fator: number };

/**
 * Nota nos palpites de jogadores (pedido do usuário): jogador em alta ou em baixa pela nota da partida tem as
 * estatísticas ajustadas em 30% da diferença entre a média dos últimos 5 e a da temporada, até ±5%. Sem tendência
 * clara (ou com menos de 5 jogos com nota), fator 1.
 */
export function resumoNotaNBA(jogos: { nota?: number; min: number }[]): NotaResumoNBA | null {
  const notas = jogos.filter((g) => g.nota !== undefined && g.min > 0).map((g) => g.nota!);
  if (notas.length < MIN_JOGOS_NOTA_NBA) return null;
  const media5 = media(notas.slice(0, 5)), temporada = media(notas), tendencia = tendenciaNotaNBA(media5, temporada);
  const r = temporada > 0 ? media5 / temporada : 1;
  const fator = tendencia === "normal" ? 1 : Math.round(Math.min(1 + FATOR_NOTA_MAX_NBA, Math.max(1 - FATOR_NOTA_MAX_NBA, 1 + 0.3 * (r - 1))) * 1000) / 1000;
  return { ultima: notas[0]!, media5, temporada, tendencia, fator };
}
