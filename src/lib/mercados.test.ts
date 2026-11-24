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
