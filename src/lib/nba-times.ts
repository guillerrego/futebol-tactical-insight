// Aba "Times" da NBA (pedido do usuário): todos os jogos da temporada de um time com os pontos e o resumo.
import type { PartidaRecenteNBA } from "./nba-historico";

export type TimeListaNBA = { id: string; nome: string; sigla: string; logo?: string };
export type FaixaPontos = { media: number; min: number; max: number };
export type ResumoTimeNBA = {
  jogos: number; vitorias: number; derrotas: number;
  feitos: FaixaPontos; sofridos: FaixaPontos; total: FaixaPontos;
  emCasa: { jogos: number; feitos: number; sofridos: number; total: number };
  fora: { jogos: number; feitos: number; sofridos: number; total: number };
  ultimos5: { feitos: number; sofridos: number; total: number } | null;
  ultimos10: { feitos: number; sofridos: number; total: number } | null;
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const media = (xs: number[]) => (xs.length ? r1(xs.reduce((s, x) => s + x, 0) / xs.length) : 0);
const faixa = (xs: number[]): FaixaPontos => ({ media: media(xs), min: xs.length ? Math.min(...xs) : 0, max: xs.length ? Math.max(...xs) : 0 });
const medias = (ps: PartidaRecenteNBA[]) => ({ jogos: ps.length, feitos: media(ps.map((p) => p.feitos)), sofridos: media(ps.map((p) => p.sofridos)), total: media(ps.map((p) => p.feitos + p.sofridos)) });

/** Resumo dos jogos (mais recente primeiro): médias, mínimo e máximo, casa/fora e últimos 5 e 10. */
export function resumoTimeNBA(partidas: PartidaRecenteNBA[]): ResumoTimeNBA {
  const vitorias = partidas.filter((p) => p.feitos > p.sofridos).length;
  const ult = (n: number) => { if (partidas.length < n) return null; const { jogos: _j, ...m } = medias(partidas.slice(0, n)); return m; };
  return {
    jogos: partidas.length, vitorias, derrotas: partidas.length - vitorias,
    feitos: faixa(partidas.map((p) => p.feitos)), sofridos: faixa(partidas.map((p) => p.sofridos)), total: faixa(partidas.map((p) => p.feitos + p.sofridos)),
    emCasa: medias(partidas.filter((p) => p.casa)), fora: medias(partidas.filter((p) => !p.casa)),
    ultimos5: ult(5), ultimos10: ult(10),
  };
}

/** Temporada da ESPN para uma data (a de 2026-27 é 2027). */
export const temporadaNBA = (iso: string) => { const d = new Date(iso); return d.getUTCFullYear() + (d.getUTCMonth() >= 8 ? 1 : 0); };
