import { describe, it, expect } from "vitest";
import { ajusteElo, ajusteXg, calcularElo, esperadoElo, mediaXg } from "./forca-futebol";

describe("Elo", () => {
  it("quem vence sobe, quem perde cai, e goleada mexe mais", () => {
    const e = calcularElo([{ data: "2026-01-01", casa_id: 1, fora_id: 2, gols_casa: 1, gols_fora: 0 }, { data: "2026-01-02", casa_id: 3, fora_id: 4, gols_casa: 4, gols_fora: 0 }]);
    expect(e.get(1)!.elo).toBeGreaterThan(1500);
    expect(e.get(2)!.elo).toBeLessThan(1500);
    expect(e.get(3)!.elo - 1500).toBeGreaterThan(e.get(1)!.elo - 1500);
    expect(e.get(1)!.jogos).toBe(1);
  });
  it("mando dá vantagem com Elos iguais", () => {
    expect(esperadoElo(1500, 1500)).toBeCloseTo(0.585, 2);
  });
  it("ajuste só com 10+ jogos e limitado", () => {
    const pc = { casa: 40, empate: 30, fora: 30 };
    expect(ajusteElo({ elo: 1700, jogos: 5 }, { elo: 1400, jogos: 20 }, pc, "A", "B")).toBeNull();
    const a = ajusteElo({ elo: 1700, jogos: 20 }, { elo: 1400, jogos: 20 }, pc, "A", "B")!;
    expect(a.vitoria).toBeGreaterThan(0);
    expect(a.vitoria).toBeLessThanOrEqual(4);
    expect(a.fatorCasa).toBeGreaterThan(1);
    expect(a.fatorFora).toBeLessThan(1);
  });
});

describe("xG", () => {
  it("média dos jogos com xG e ajuste dos gols", () => {
    const jogos = [1, 2, 3].map((f) => ({ fixture: f, casa_id: 10, fora_id: 20 + f }));
    const xg = new Map([1, 2, 3].map((f) => [f, { "10": 2, [String(20 + f)]: 0.8 }]));
    expect(mediaXg(10, jogos, xg)).toMatchObject({ pro: 2, jogos: 3 });
    expect(mediaXg(10, jogos, xg)!.contra).toBeCloseTo(0.8, 6);
    expect(mediaXg(10, jogos.slice(0, 2), xg)).toBeNull();
    const a = ajusteXg({ pro: 2, contra: 0.8, jogos: 3 }, { pro: 1, contra: 1.5, jogos: 3 }, 1.4, 1.2, "A", "B")!;
    expect(a.fatorCasa).toBeGreaterThan(1);
    expect(a.fatorFora).toBeLessThan(1);
    expect(a.fatorCasa).toBeLessThanOrEqual(1.1);
  });
});
