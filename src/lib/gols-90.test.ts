import { describe, expect, it } from "vitest";
import { golsNoventa } from "./gols-90";

describe("placar dos 90 minutos", () => {
  it("usa o placar do tempo normal quando houve prorrogação ou pênaltis", () => {
    expect(golsNoventa({ fixture: { status: { short: "AET" } }, goals: { home: 2, away: 1 }, score: { fulltime: { home: 1, away: 1 } } })).toEqual({ home: 1, away: 1 });
    expect(golsNoventa({ fixture: { status: { short: "PEN" } }, goals: { home: 0, away: 0 }, score: { fulltime: { home: 0, away: 0 } } })).toEqual({ home: 0, away: 0 });
  });
  it("jogo normal ou sem o dado usa os gols", () => {
    expect(golsNoventa({ fixture: { status: { short: "FT" } }, goals: { home: 3, away: 1 }, score: { fulltime: { home: 3, away: 1 } } })).toEqual({ home: 3, away: 1 });
    expect(golsNoventa({ fixture: { status: { short: "AET" } }, goals: { home: 2, away: 1 } })).toEqual({ home: 2, away: 1 });
  });
});
