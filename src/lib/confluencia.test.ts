import { describe, it, expect } from "vitest";
import { palpitesRepetidos } from "./confluencia";

describe("palpites que se repetem", () => {
  it("junta por jogo + mercado e conta os lugares", () => {
    const r = palpitesRepetidos([
      ["Lista EV+", [{ fixture: 1, jogo: "A × B", mercado: "A ou empate", chance: 80, odd: 1.3, ev: 4 }, { fixture: 2, jogo: "C × D", mercado: "Mais de 1.5 gols", chance: 78 }]],
      ["Certeiras do dia", [{ fixture: 1, jogo: "A × B", mercado: "A ou empate" }]],
      ["Card 85%+", [{ fixture: 1, jogo: "A × B", mercado: "A ou empate", chance: 86 }]],
      ["Card 75%+", [{ fixture: 1, jogo: "A × B", mercado: "A ou empate" }, { fixture: 3, jogo: "E × F", mercado: "X" }]],
      ["Cotações", [{ fixture: 2, jogo: "C × D", mercado: "Mais de 1.5 gols" }]],
    ]);
    expect(r.map((p) => p.mercado)).toEqual(["A ou empate", "Mais de 1.5 gols"]);
    expect(r[0]!.fontes).toEqual(["Lista EV+", "Certeiras do dia", "Card 85%+"]);
    expect(r[0]).toMatchObject({ chance: 80, odd: 1.3 });
  });
  it("85% e 75% do card contam como um lugar só", () => {
    expect(palpitesRepetidos([["Card 85%+", [{ fixture: 1, jogo: "", mercado: "m" }]], ["Card 75%+", [{ fixture: 1, jogo: "", mercado: "m" }]]])).toEqual([]);
  });
});
