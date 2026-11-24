import { describe, expect, it } from "vitest";
import { mercadosPrincipais, golsEsperados } from "./principais";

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
