import { describe, expect, it } from "vitest";
import { multiplaPanoramaNBA } from "./panorama-nba";

describe("múltipla do panorama NBA", () => {
  it("3 pernas de grupos diferentes, odd total 1,85–2,00, maior chance", () => {
    const m = multiplaPanoramaNBA([
      { nome: "Mais de 220.5 pontos", prob: 80, odd: 1.25, grupo: "total" },
      { nome: "Menos de 230.5 pontos", prob: 82, odd: 1.22, grupo: "total" },
      { nome: "Vitória A", prob: 78, odd: 1.28, grupo: "resultado" },
      { nome: "A: Mais de 110.5 pontos", prob: 76, odd: 1.3, grupo: "time:A" },
      { nome: "Fulano · 20+ pontos", prob: 85, odd: 1.2, oddEstimada: true, grupo: "jogador:1" },
    ])!;
    expect(m.pernas.length).toBe(3);
    expect(new Set(m.pernas.map((p) => p.mercado)).size).toBe(3);
    expect(m.odd).toBeGreaterThanOrEqual(1.85);
    expect(m.odd).toBeLessThanOrEqual(2);
    expect(m.pernas.filter((p) => /pontos$/.test(p.mercado) && !p.mercado.includes(":") && !p.mercado.includes("·")).length).toBeLessThanOrEqual(1);
  });
  it("sem combinação na faixa, nada", () => {
    expect(multiplaPanoramaNBA([{ nome: "x", prob: 90, odd: 1.05, grupo: "a" }, { nome: "y", prob: 90, odd: 1.05, grupo: "b" }, { nome: "z", prob: 90, odd: 1.05, grupo: "c" }])).toBeNull();
  });
});
