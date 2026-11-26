import { describe, it, expect } from "vitest";
import { lerOdds99, oddsDoJogo } from "./odds-99play";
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
import { oportunidadesEV } from "./odds-99play";
describe("EV+", () => {
  it("mostra só resultados com valor esperado positivo", () => {
    const r = oportunidadesEV([{ id: 1, casa: "Plzen", fora: "Benfica", percent: { casa: 20, empate: 20, fora: 60 } }], lerOdds99(md));
    expect(r).toEqual([{ id: 1, jogo: "Plzen × Benfica", resultado: "Plzen", prob: 20, odd: 5.5, ev: 10 }]);
  });
});
