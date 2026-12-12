import { describe, expect, it } from "vitest";
import { matrizPlacares, mercadosExtras } from "./mercados";
import { acertou } from "./acertos";
import { lerCombinacao, ehParImpar, combinacaoResultado } from "./odds-99play";
import { tipoMercado } from "./mercados-dia";

describe("mercadosExtras", () => {
  const ms = mercadosExtras(matrizPlacares(1.6, 1.1), "A", "B", { casa: 45, empate: 28, fora: 27 });
  const p = (n: string) => ms.find((x) => x.nome === n)!.prob;
  it("gols de cada time somam 100 nas duas pontas da linha", () => {
    expect(p("A: Mais de 0.5 gols") + p("A: Menos de 0.5 gols")).toBeCloseTo(100, 5);
    expect(p("A: Mais de 0.5 gols")).toBeGreaterThan(p("B: Mais de 0.5 gols"));
  });
  it("combinação nunca passa da chance do resultado", () => {
    expect(p("Vitória A e ambos marcam")).toBeLessThan(45);
    expect(p("Vitória A e Mais de 1.5 gols") + p("Vitória A e Menos de 1.5 gols")).toBeCloseTo(45, 5);
    expect(p("A vence sem sofrer gol")).toBeLessThan(45);
  });
  it("par e ímpar somam 100", () => { expect(p("Gols: par") + p("Gols: ímpar")).toBeCloseTo(100, 5); });
});

describe("acertou (novos mercados)", () => {
  it("confere pelo placar", () => {
    expect(acertou("A: Mais de 1.5 gols", "A", "B", 2, 1)).toBe(true);
    expect(acertou("B: Menos de 0.5 gols", "A", "B", 2, 1)).toBe(false);
    expect(acertou("Vitória A e ambos marcam", "A", "B", 2, 1)).toBe(true);
    expect(acertou("Vitória A e ambos marcam", "A", "B", 2, 0)).toBe(false);
    expect(acertou("Empate e Menos de 2.5 gols", "A", "B", 1, 1)).toBe(true);
    expect(acertou("A vence sem sofrer gol", "A", "B", 1, 0)).toBe(true);
    expect(acertou("B vence sem sofrer gol", "A", "B", 1, 0)).toBe(false);
    expect(acertou("Gols: ímpar", "A", "B", 2, 1)).toBe(true);
    expect(acertou("1º tempo: Mais de 0.5 gols", "A", "B", 2, 1)).toBe(null);
  });
});

describe("leitura da 99play", () => {
  it("lê as combinações e par/ímpar", () => {
    expect(lerCombinacao("A e Sim", "A", "B")).toBe("Vitória {C} e ambos marcam");
    expect(lerCombinacao("Empate & Mais de 2,5", "A", "B")).toBe("Empate e Mais de 2.5 gols");
    expect(lerCombinacao("B/Menos de 3,5", "A", "B")).toBe("Vitória {F} e Menos de 3.5 gols");
    expect(ehParImpar("Total de gols par/ímpar")).toBe(true);
    expect(ehParImpar("1º tempo - par/ímpar")).toBe(false);
    expect(combinacaoResultado("Vencedor do encontro e ambas equipes marcam")).toBe(true);
    expect(combinacaoResultado("Vencedor do encontro")).toBe(false);
    expect(combinacaoResultado("Total de gols")).toBe(false);
  });
  it("classifica os tipos novos", () => {
    expect(tipoMercado("Vitória A e ambos marcam")).toBe("Resultado + gols");
    expect(tipoMercado("A vence sem sofrer gol")).toBe("Resultado + gols");
    expect(tipoMercado("Gols: par")).toBe("Gols par/ímpar");
    expect(tipoMercado("A: Mais de 1.5 gols")).toBe("Gols de cada time");
  });
});
