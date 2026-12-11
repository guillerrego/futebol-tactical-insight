import { describe, expect, it } from "vitest";
import { ajusteDeRisco, alertasJogoNBA, oddMinimaNBA, valorNBA } from "./nba-valor";

const fator = { pts: 1, reb: 1, ast: 1, tres: 1, pr: 1, pa: 1, ra: 1, pra: 1 };

describe("valor da NBA", () => {
  it("mistura a chance do app com a da casa e calcula o EV", () => {
    // 0,6×75 + 0,4×(100/1,87/1,05 = 50,9) = 65,4 → 65; 0,65×1,87 − 1 = +21,6%
    expect(valorNBA(75, 1.87)).toEqual({ chance: 65, ev: 22 });
  });
  it("odd baixa demais não tem valor", () => {
    expect(valorNBA(80, 1.15).ev).toBeLessThanOrEqual(0);
  });
  it("sem odd não avalia", () => {
    expect(valorNBA(80, 0)).toEqual({ chance: 0, ev: 0 });
  });
  it("odd mínima com 5% de folga", () => {
    expect(oddMinimaNBA(80)).toBe(1.31);
    expect(oddMinimaNBA(0)).toBe(0);
  });
});

describe("avisos do jogo", () => {
  it("jogo seguido e lavada com o favorito", () => {
    const a = alertasJogoNBA({ "1": { fator, b2b: true, lavada: true, margem: 14.2 }, "2": { fator, b2b: false, lavada: true, margem: -14.2 } }, { "1": "Celtics", "2": "Wizards" });
    expect(a.map((x) => x.tipo)).toEqual(["b2b", "lavada"]);
    expect(a[0]!.texto).toContain("Celtics");
    expect(a[1]!.texto).toContain("~14 pontos a favor de Celtics");
  });
  it("sem riscos, sem avisos", () => {
    expect(alertasJogoNBA({ "1": { fator, b2b: false, lavada: false, margem: 3 } }, {})).toEqual([]);
  });
  it("reconhece os ajustes de risco", () => {
    expect(ajusteDeRisco("jogo seguido")).toBe(true);
    expect(ajusteDeRisco("risco de lavada (diferença esperada 13)")).toBe(true);
    expect(ajusteDeRisco("adversário cede +5% de pontos")).toBe(false);
  });
});
