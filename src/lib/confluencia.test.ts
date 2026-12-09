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

import { juntarRepetidos, resumoRepetidos } from "./confluencia";
describe("estatísticas dos palpites que se repetem", () => {
  const item = (mercado: string, fontes: string[], hora = "2099-01-01T00:00:00Z") => ({ fixture: 1, jogo: "A × B", mercado, hora, chance: 80, odd: 1.4, fontes, lugares: 0 });
  it("primeiro valor vale; antes do jogo, novos lugares somam; depois, nada muda", () => {
    const a = juntarRepetidos([], [item("m", ["Lista EV+", "Card 85%+"])]);
    expect(a[0]!.lugares).toBe(2);
    const b = juntarRepetidos(a, [{ ...item("m", ["Certeiras do dia", "Lista EV+"]), chance: 50 }]);
    expect(b[0]).toMatchObject({ chance: 80, lugares: 3 });
    expect(juntarRepetidos([], [item("x", ["Lista EV+", "Cotações"], "2000-01-01T00:00:00Z")])).toEqual([]);
  });
  it("resumo geral, por lugares e por fonte", () => {
    const r = resumoRepetidos([
      { chance: 80, odd: 1.5, lugares: 2, fontes: ["Lista EV+", "Card 75%+"], resultado: "ganhou" },
      { chance: 80, odd: 1.5, lugares: 3, fontes: ["Lista EV+", "Cotações", "Card 85%+"], resultado: "perdeu" },
      { chance: 70, lugares: 2, fontes: ["Card 85%+", "Certeiras do dia"], resultado: "ganhou" },
      { chance: 70, lugares: 2, fontes: ["Card 85%+", "Certeiras do dia"], resultado: null },
    ]);
    expect(r.geral).toMatchObject({ resolvidos: 3, acertos: 2, comOdd: 2, lucro: -0.5 });
    expect(r.porLugares.map((l) => l.nome)).toEqual(["2 lugares", "3 lugares"]);
    expect(r.porFonte.find((l) => l.nome === "Lista EV+")).toMatchObject({ resolvidos: 2, acertos: 1 });
    expect(r.pendentes).toBe(1);
  });
});
