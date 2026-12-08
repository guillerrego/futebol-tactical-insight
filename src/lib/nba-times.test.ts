import { describe, it, expect } from "vitest";
import { resumoTimeNBA, temporadaNBA } from "./nba-times";

const p = (feitos: number, sofridos: number, casa: boolean, dia: number) => ({ id: String(dia), hora: `2026-11-${String(dia).padStart(2, "0")}T00:00:00Z`, adversario: "X", casa, feitos, sofridos });

describe("aba Times da NBA", () => {
  it("resume os pontos de todos os jogos", () => {
    const r = resumoTimeNBA([p(110, 100, true, 6), p(120, 115, false, 5), p(95, 105, true, 4), p(100, 98, false, 3), p(130, 120, true, 2), p(105, 110, false, 1)]);
    expect(r).toMatchObject({ jogos: 6, vitorias: 4, derrotas: 2 });
    expect(r.feitos).toEqual({ media: 110, min: 95, max: 130 });
    expect(r.total.max).toBe(250);
    expect(r.emCasa).toMatchObject({ jogos: 3, feitos: 111.7 });
    expect(r.ultimos5).toMatchObject({ feitos: 111 });
    expect(r.ultimos10).toBeNull();
  });
  it("temporada da ESPN", () => {
    expect(temporadaNBA("2026-12-07T00:00:00Z")).toBe(2027);
    expect(temporadaNBA("2027-04-10T00:00:00Z")).toBe(2027);
  });
});
