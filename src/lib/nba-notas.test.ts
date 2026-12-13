import { describe, expect, it } from "vitest";
import { gameScoreNBA, compactarBoxscoreNBA } from "./nba-jogadores";
import { notasJogadoresNBA, tendenciaNotaNBA } from "./nba-notas";

describe("nota da partida (Game Score)", () => {
  it("calcula pela fórmula de Hollinger", () => {
    // 30 pts, 11-20 FG, 6-8 FT, 2 OREB, 6 DREB, 2 STL, 5 AST, 1 BLK, 3 PF, 4 TO
    expect(gameScoreNBA({ pts: 30, fgm: 11, fga: 20, ftm: 6, fta: 8, oreb: 2, dreb: 6, stl: 2, ast: 5, blk: 1, pf: 3, tov: 4 })).toBe(23.8);
  });
  it("lê a nota do boxscore da ESPN", () => {
    const b = compactarBoxscoreNBA({ boxscore: { players: [{ team: { id: "1", displayName: "A" }, statistics: [{ names: ["MIN", "PTS", "FG", "3PT", "FT", "REB", "AST", "TO", "STL", "BLK", "OREB", "DREB", "PF"],
      athletes: [{ athlete: { id: "9", displayName: "J" }, stats: ["36", "30", "11-20", "2-5", "6-8", "8", "5", "4", "2", "1", "2", "6", "3"] }] }] }] } }, "e", "2026-12-01T00:00:00Z");
    expect(b.v).toBe(2);
    expect(b.times["1"]![0]!.linha.nota).toBe(23.8);
  });
  it("tendência e lista", () => {
    expect(tendenciaNotaNBA(20, 15)).toBe("alta");
    expect(tendenciaNotaNBA(11, 15)).toBe("baixa");
    expect(tendenciaNotaNBA(16, 15)).toBe("normal");
    const jogos = [25, 22, 20, 21, 24, 10, 12, 11].map((nota, i) => ({ jogo: String(i), hora: "", min: 32, pts: 0, reb: 0, ast: 0, tres: 0, nota }));
    const r = notasJogadoresNBA({ id: "x", hora: "h", casa: "C", fora: "F" }, [{ id: "1", nome: "J", timeId: "1", time: "C", jogos }], new Set());
    expect(r[0]!.ultima).toBe(25);
    expect(r[0]!.media5).toBe(22.4);
    expect(r[0]!.tendencia).toBe("alta");
  });
});

describe("nota nos palpites", () => {
  it("ajusta até 5% só quando há tendência", async () => {
    const { resumoNotaNBA } = await import("./nba-notas");
    const alta = [30, 28, 29, 31, 30, 15, 14, 16, 15, 15].map((nota) => ({ nota, min: 34 }));
    const r = resumoNotaNBA(alta)!;
    expect(r.tendencia).toBe("alta");
    expect(r.fator).toBeGreaterThan(1);
    expect(r.fator).toBeLessThanOrEqual(1.05);
    expect(resumoNotaNBA([15, 15, 15, 15, 15, 15].map((nota) => ({ nota, min: 30 })))!.fator).toBe(1);
    expect(resumoNotaNBA([{ min: 30 }, { nota: 10, min: 30 }])).toBeNull();
  });
});
