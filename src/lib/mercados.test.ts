import { describe, expect, it } from "vitest";
import { calcularMercados } from "./mercados";

const pred = (home: string, draw: string, away: string) => ({ predictions: { percent: { home, draw, away } } });

describe("calcularMercados", () => {
  it("não mostra mercados abaixo de 75%", () => {
    const m = calcularMercados(pred("45%", "45%", "10%"), "Santos", "Grêmio");
    expect(m.every((x) => x.prob >= 75)).toBe(true);
    expect(m.find((x) => x.nome === "Vitória Santos")).toBeUndefined();
  });
  it("inclui dupla chance quando soma 75% ou mais", () => {
    const m = calcularMercados(pred("45%", "45%", "10%"), "Santos", "Grêmio");
    expect(m.find((x) => x.nome === "Santos ou empate")?.prob).toBe(90);
  });
});

import { matrizPlacares, tauDixonColes } from "./mercados";
describe("Dixon-Coles", () => {
  it("aumenta 0×0 e 1×1, diminui 1×0 e 0×1, e soma 1", () => {
    const m = matrizPlacares(1.4, 1.1), p0 = matrizPlacares(1.4, 1.1, 0);
    expect(m.flat().reduce((s, x) => s + x, 0)).toBeCloseTo(1, 6);
    expect(m[0]![0]!).toBeGreaterThan(p0[0]![0]!);
    expect(m[1]![1]!).toBeGreaterThan(p0[1]![1]!);
    expect(m[1]![0]!).toBeLessThan(p0[1]![0]!);
    expect(tauDixonColes(2, 3, 1, 1)).toBe(1);
  });
  it("nunca fica negativo com médias altas", () => {
    expect(matrizPlacares(4, 3.5).flat().every((x) => x >= 0)).toBe(true);
  });
});
