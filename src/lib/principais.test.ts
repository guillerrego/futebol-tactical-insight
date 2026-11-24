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

describe("linhas de gols", () => {
  it("cobre 0.5 a 5.5 e mais+menos = 100", () => {
    const l = previsaoGols(base)!.linhas;
    expect(l.map((x) => x.linha)).toEqual([0.5, 1.5, 2.5, 3.5, 4.5, 5.5]);
    expect(l.every((x) => x.mais + x.menos === 100)).toBe(true);
  });
});

describe("linhas individuais", () => {
  it("cada time tem 0.5 a 5.5 e time mais forte tem mais chance de +0.5", () => {
    const p = previsaoGols(base)!;
    expect(p.linhasCasa).toHaveLength(6);
    expect(p.linhasCasa[0]!.mais).toBeGreaterThan(p.linhasFora[0]!.mais);
  });
});
