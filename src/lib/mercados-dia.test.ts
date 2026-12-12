import { describe, expect, it } from "vitest";
import { rankingMercados, tipoMercado } from "./mercados-dia";

describe("tipoMercado", () => {
  it("separa os tipos pelos nomes do app", () => {
    expect(tipoMercado("Escanteios: Mais de 8.5")).toBe("Escanteios");
    expect(tipoMercado("Cartões: Menos de 5.5")).toBe("Cartões");
    expect(tipoMercado("1º tempo: Mais de 0.5 gols")).toBe("Gols no 1º tempo");
    expect(tipoMercado("Ambos marcam: sim")).toBe("Ambos marcam");
    expect(tipoMercado("Mais de 1.5 gols")).toBe("Gols do jogo");
    expect(tipoMercado("Flamengo ou empate")).toBe("Dupla chance");
    expect(tipoMercado("Flamengo ou Vasco (sem empate)")).toBe("Dupla chance");
    expect(tipoMercado("Vitória Flamengo")).toBe("Resultado (1x2)");
    expect(tipoMercado("Empate")).toBe("Resultado (1x2)");
    expect(tipoMercado("Flamengo marca")).toBe("Gols de cada time");
    expect(tipoMercado("Vasco não marca")).toBe("Gols de cada time");
    expect(tipoMercado("Handicap Flamengo -1.5")).toBe("Handicap");
  });
});

describe("rankingMercados", () => {
  it("conta só chance 70%+ e EV 5%+ e ordena pelos tipos com mais palpites bons", () => {
    const r = rankingMercados([
      { fixture: 1, mercado: "Mais de 1.5 gols", chance: 80, odd: 1.4, ev: 12 },
      { fixture: 2, mercado: "Mais de 1.5 gols", chance: 75, odd: 1.45, ev: 9 },
      { fixture: 2, mercado: "Mais de 1.5 gols", chance: 75, odd: 1.45, ev: 9 },
      { fixture: 1, mercado: "Escanteios: Mais de 7.5", chance: 78, odd: 1.4, ev: 9 },
      { fixture: 3, mercado: "Escanteios: Mais de 7.5", chance: 65, odd: 1.7, ev: 10 },
      { fixture: 3, mercado: "Vitória A", chance: 72, odd: 1.4, ev: 1 },
    ]);
    expect(r.map((x) => x.tipo)).toEqual(["Gols do jogo", "Escanteios", "Resultado (1x2)"]);
    expect(r[0]!.bons.length).toBe(2);
    expect(r[0]!.chanceMedia).toBe(77.5);
    expect(r[1]!.comOdd).toBe(2);
    expect(r[2]!.bons.length).toBe(0);
  });
});
