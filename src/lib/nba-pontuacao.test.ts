import { describe, it, expect } from "vitest";
import { pontuacaoDoTime, temporadaNBA } from "./nba-pontuacao";

const p = (feitos: number, dia: number, adversario = "X") => ({ id: String(dia), hora: `2026-11-${String(dia).padStart(2, "0")}T00:00:00Z`, adversario, casa: dia % 2 === 0, feitos, sofridos: 100 });

describe("menor e maior pontuação da temporada", () => {
  it("acha o menor, o maior e a média", () => {
    const r = pontuacaoDoTime([p(110, 6), p(98, 5, "Celtics"), p(131, 4, "Lakers"), p(98, 3), p(120, 2)]);
    expect(r.jogos).toBe(5);
    expect(r.media).toBe(111.4);
    expect(r.menor).toMatchObject({ pontos: 98, adversario: "Celtics" }); // empate: o mais recente
    expect(r.maior).toMatchObject({ pontos: 131, adversario: "Lakers" });
  });
  it("sem jogos", () => {
    expect(pontuacaoDoTime([])).toEqual({ jogos: 0, media: 0, menor: null, maior: null });
  });
  it("temporada da ESPN", () => {
    expect(temporadaNBA("2026-12-07T00:00:00Z")).toBe(2027);
  });
});

import { estiloTimesNBA, lerStatsTimeNBA } from "./nba-pontuacao";
describe("jeito de jogar (ritmo)", () => {
  it("lê as médias da ESPN e compara com a liga", () => {
    const st = lerStatsTimeNBA({ results: { stats: { categories: [{ stats: [{ name: "avgFieldGoalsAttempted", value: 87.8 }, { name: "avgFreeThrowsAttempted", value: 23.2 }, { name: "avgPoints", value: 115.5 }] }, { stats: [{ name: "avgOffensiveRebounds", value: 13.5 }, { name: "avgTurnovers", value: 13.9 }, { name: "avgThreePointFieldGoalsAttempted", value: 35 }] }] } } });
    expect(st).toMatchObject({ fga: 87.8, tpa: 35 });
    const s = (fga: number) => ({ fga, fta: 20, oreb: 10, tov: 14, pts: 112, tpa: 35 });
    const e = estiloTimesNBA(new Map([["a", s(95)], ["b", s(88)], ["c", s(82)]]));
    expect(e.get("a")!.ritmo).toBe("alto");
    expect(e.get("b")!.ritmo).toBe("médio");
    expect(e.get("c")!.ritmo).toBe("baixo");
    expect(e.get("a")!.posses).toBe(107.8);
    expect(lerStatsTimeNBA({})).toBeNull();
  });
});
