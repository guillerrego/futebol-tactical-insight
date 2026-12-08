// Aba "Pontuação" da NBA (pedido do usuário): menor e maior pontuação de cada time na temporada.
import type { PartidaRecenteNBA } from "./nba-historico";

export type JogoMarca = { pontos: number; adversario: string; casa: boolean; hora: string };
export type PontuacaoTimeNBA = { id: string; nome: string; sigla: string; logo?: string; jogos: number; media: number; menor: JogoMarca | null; maior: JogoMarca | null };

/** Menor e maior número de pontos marcados (o jogo mais recente em caso de empate) e a média. */
export function pontuacaoDoTime(partidas: PartidaRecenteNBA[]): Pick<PontuacaoTimeNBA, "jogos" | "media" | "menor" | "maior"> {
  if (!partidas.length) return { jogos: 0, media: 0, menor: null, maior: null };
  const marca = (p: PartidaRecenteNBA): JogoMarca => ({ pontos: p.feitos, adversario: p.adversario, casa: p.casa, hora: p.hora });
  // partidas vêm do mais recente para o mais antigo: o primeiro encontrado é o mais recente.
  const menor = partidas.reduce((a, p) => (p.feitos < a.feitos ? p : a));
  const maior = partidas.reduce((a, p) => (p.feitos > a.feitos ? p : a));
  return { jogos: partidas.length, media: Math.round(partidas.reduce((s, p) => s + p.feitos, 0) / partidas.length * 10) / 10, menor: marca(menor), maior: marca(maior) };
}

/** Temporada da ESPN para uma data (a de 2026-27 é 2027). */
export const temporadaNBA = (iso: string) => { const d = new Date(iso); return d.getUTCFullYear() + (d.getUTCMonth() >= 8 ? 1 : 0); };
