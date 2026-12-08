// Aba "Pontuação" da NBA (pedido do usuário): menor e maior pontuação de cada time na temporada.
import type { PartidaRecenteNBA } from "./nba-historico";

export type JogoMarca = { pontos: number; adversario: string; casa: boolean; hora: string };
export type PontuacaoTimeNBA = { id: string; nome: string; sigla: string; logo?: string; jogos: number; media: number; menor: JogoMarca | null; maior: JogoMarca | null; estilo?: EstiloTimeNBA };

/** Médias por jogo da ESPN usadas para o jeito de jogar. */
export type StatsTimeNBA = { fga: number; fta: number; oreb: number; tov: number; pts: number; tpa: number };
export type NivelNBA = "alto" | "médio" | "baixo";
/**
 * Jeito de jogar: posses por jogo (FGA + 0,44 × FTA − rebotes ofensivos + erros), pontos a cada 100 posses e parte
 * dos arremessos que são de 3. Alto/médio/baixo = terço de cima, do meio ou de baixo da liga.
 */
export type EstiloTimeNBA = { posses: number; ritmo: NivelNBA; pontos100: number; eficiencia: NivelNBA; tres: number; chuteDe3: NivelNBA };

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

const nivel = (v: number, todos: number[]): NivelNBA => {
  const ord = [...todos].sort((a, b) => a - b), n = ord.length;
  const corte1 = ord[Math.floor(n / 3)] ?? v, corte2 = ord[Math.floor(2 * n / 3)] ?? v;
  return v >= corte2 ? "alto" : v < corte1 ? "baixo" : "médio";
};

/** Jeito de jogar de cada time, comparado com o resto da liga (times sem dados ficam sem estilo). */
export function estiloTimesNBA(stats: Map<string, StatsTimeNBA>): Map<string, EstiloTimeNBA> {
  const base = [...stats].filter(([, s]) => s.fga > 0).map(([id, s]) => {
    const posses = s.fga + 0.44 * s.fta - s.oreb + s.tov;
    return { id, posses, pontos100: posses > 0 ? s.pts / posses * 100 : 0, tres: s.fga > 0 ? s.tpa / s.fga * 100 : 0 };
  });
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return new Map(base.map((b) => [b.id, {
    posses: r1(b.posses), ritmo: nivel(b.posses, base.map((x) => x.posses)),
    pontos100: r1(b.pontos100), eficiencia: nivel(b.pontos100, base.map((x) => x.pontos100)),
    tres: Math.round(b.tres), chuteDe3: nivel(b.tres, base.map((x) => x.tres)),
  }]));
}

/** Lê as médias por jogo da resposta `teams/{id}/statistics` da ESPN. */
export function lerStatsTimeNBA(j: { results?: { stats?: { categories?: { stats?: { name?: string; value?: number }[] }[] } } }): StatsTimeNBA | null {
  const v = new Map<string, number>();
  for (const c of j.results?.stats?.categories ?? []) for (const s of c.stats ?? []) if (s.name && typeof s.value === "number") v.set(s.name, s.value);
  const g = (n: string) => v.get(n);
  const fga = g("avgFieldGoalsAttempted"), fta = g("avgFreeThrowsAttempted"), oreb = g("avgOffensiveRebounds"), tov = g("avgTurnovers"), pts = g("avgPoints"), tpa = g("avgThreePointFieldGoalsAttempted");
  if ([fga, fta, oreb, tov, pts].some((x) => x === undefined)) return null;
  return { fga: fga!, fta: fta!, oreb: oreb!, tov: tov!, pts: pts!, tpa: tpa ?? 0 };
}
