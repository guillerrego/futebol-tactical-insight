import { describe, expect, it } from "vitest";
import { mercadosPrincipais, golsEsperados, previsaoGols } from "./principais";

const base = { casa: "A", fora: "B", lc: 2.5, lf: 0.3, desfCasa: 0, desfFora: 0 };
describe("mercados principais", () => {
  it("só mostra mercados com 85% ou mais", () => {
    const m = mercadosPrincipais(base);
    expect(m.length).toBeGreaterThan(0);
    expect(m.every((x) => x.prob >= 85)).toBe(true);
  });
  it("desfalques reduzem os gols esperados do time", () => {
    expect(golsEsperados({ ...base, desfCasa: 5 }).gc).toBeLessThan(golsEsperados(base).gc);
  });
});

describe("previsão de gols", () => {
  it("faixa contém a média e cobre ao menos 70%", () => {
    const p = previsaoGols(base)!;
    expect(p.total).toBeCloseTo(2.8, 1);
    expect(p.min).toBeLessThanOrEqual(3);
    expect(p.max).toBeGreaterThanOrEqual(3);
    expect(p.chance).toBeGreaterThanOrEqual(70);
  });
  it("dá faixa de gols para cada time", () => {
    const p = previsaoGols(base)!;
    expect(p.timeCasa.provavel).toBe(2);
    expect(p.timeFora.provavel).toBe(0);
    expect(p.timeCasa.max).toBeGreaterThan(p.timeFora.max);
  });
});
