import { describe, it, expect } from "vitest";
import { lerOdds99, oddsDoJogo, oportunidadesEV } from "./odds-99play";
const md = "Europa League\n\n**FC Viktoria Plzen**Hoje · 14:45 **VS** Europa**Benfica**\n\n1 **5.50**X **4.50**2 **1.45**\n\n**FC Salzburgo**Hoje · 14:45 **VS** Europa**FC Ararat-Armenia**\n\n1 **1.12**X **7.50**2 **15.00**";
describe("odds 99play", () => {
  it("lê as três odds de cada jogo", () => {
    expect(lerOdds99(md)[0]).toEqual({ casa: "FC Viktoria Plzen", fora: "Benfica", um: 5.5, empate: 4.5, dois: 1.45 });
  });
  it("encontra o jogo mesmo com nomes diferentes", () => {
    expect(oddsDoJogo(lerOdds99(md), "Salzburg", "Ararat-Armenia")?.um).toBe(1.12);
    expect(oddsDoJogo(lerOdds99(md), "Plzen", "Porto")).toBeNull();
  });
});
describe("EV+", () => {
  it("mostra só resultados com probabilidade alta e valor esperado positivo", () => {
    const r = oportunidadesEV([{ id: 1, casa: "Plzen", fora: "Benfica", percent: { casa: 15, empate: 45, fora: 80 } }], lerOdds99(md));
    expect(r).toEqual([{ id: 1, jogo: "Plzen × Benfica", resultado: "Benfica", prob: 80, odd: 1.45, ev: 16 }]);
  });
  it("inclui 75% e descarta 74%", () => {
    const jogos = [
      { id: 1, casa: "Plzen", fora: "Benfica", percent: { casa: 0, empate: 0, fora: 75 } },
      { id: 2, casa: "Plzen", fora: "Benfica", percent: { casa: 0, empate: 0, fora: 74 } },
    ];
    const r = oportunidadesEV(jogos, lerOdds99(md));
    expect(r.map((x) => x.prob)).toEqual([75]);
  });
});
