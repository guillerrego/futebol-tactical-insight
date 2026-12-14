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

describe("odd de fechamento NBA", () => {
  it("acha total, time, vencedor e handicap", async () => {
    const { oddMercadoNBA99 } = await import("./panorama-nba");
    const t = { eventoId: 1, casa: "Lakers", fora: "Celtics", linha: 224.5, mais: 1.9, menos: 1.9, variacoes: [{ linha: 218.5, mais: 1.4, menos: 2.8 }],
      times: [{ nome: "Lakers", linha: 112.5, mais: 1.85, menos: 1.95 }], vencedor: { Lakers: 1.7, Celtics: 2.2 }, handicaps: [{ nome: "Lakers", linha: -3.5, odd: 1.9 }] };
    const igual = (a: string, b: string) => a.includes(b) || b.includes(a);
    expect(oddMercadoNBA99(t, "Los Angeles Lakers", "Boston Celtics", "Mais de 218.5 pontos", igual)).toBe(1.4);
    expect(oddMercadoNBA99(t, "", "", "Los Angeles Lakers: Menos de 112.5 pontos", igual)).toBe(1.95);
    expect(oddMercadoNBA99(t, "", "", "Vitória Boston Celtics", igual)).toBe(2.2);
    expect(oddMercadoNBA99(t, "", "", "Handicap Los Angeles Lakers -3.5", igual)).toBe(1.9);
    expect(oddMercadoNBA99(t, "", "", "LeBron · 20+ pontos", igual)).toBeUndefined();
  });
});
