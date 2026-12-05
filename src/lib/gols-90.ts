// Placar dos 90 minutos: mercados de futebol valem só o tempo normal (com acréscimos), sem prorrogação nem pênaltis.
// A API-Football põe em `goals` o placar com prorrogação; nos jogos que foram para a prorrogação (AET/PEN) o
// placar dos 90 minutos fica em `score.fulltime`.

type Gols = { home?: number | null; away?: number | null };
export type FixtureGols = { fixture?: { status?: { short?: string } }; goals?: Gols; score?: { fulltime?: Gols } };

export const FOI_PRORROGACAO = new Set(["AET", "PEN"]);

export function golsNoventa(f: FixtureGols): { home: number | null; away: number | null } {
  const ft = f.score?.fulltime;
  if (FOI_PRORROGACAO.has(f.fixture?.status?.short ?? "") && typeof ft?.home === "number" && typeof ft?.away === "number") return { home: ft.home, away: ft.away };
  return { home: f.goals?.home ?? null, away: f.goals?.away ?? null };
}
