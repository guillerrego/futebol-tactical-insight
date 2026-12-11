import { describe, it, expect } from "vitest";
import { lerEvento99, linkEvento99, oddsDoJogo, oportunidadesEV, type Evento99 } from "./odds-99play";
const ev: Evento99 = { id: 1, competitors: [{ name: "Viktoria Plzen" }, { name: "Benfica" }], markets: [
  { name: "1x2", odds: [{ label: "Viktoria Plzen", price: 5.5 }, { label: "Empate", price: 4.5 }, { label: "Benfica", price: 1.45 }] },
  { name: "Total", odds: [{ label: "Menos de 4,5", price: 1.3 }, { label: "Mais de 1,5", price: 1.2 }, { label: "Mais de 2,25", price: 1.4 }] },
  { name: "Handicap", odds: [{ label: "Benfica (-1,5)", price: 2.1 }, { label: "Viktoria Plzen (+1,5)", price: 1.7 }, { label: "Benfica (-1,25)", price: 1.9 }] },
  { name: "Ambas equipes marcam", odds: [{ label: "Sim", price: 1.9 }, { label: "Não", price: 1.8 }] },
  { name: "Benfica para marcar", odds: [{ label: "Sim", price: 1.1 }, { label: "Não", price: 6 }] },
] };
const lista = [lerEvento99(ev)!];
describe("odds 99play", () => {
  it("lê 1X2 e outros mercados com os nomes do app", () => {
    expect(lista[0]).toMatchObject({ eventoId: 1, um: 5.5, empate: 4.5, dois: 1.45 });
    expect(lista[0]!.mercados).toMatchObject({ "Menos de 4.5 gols": 1.3, "Mais de 1.5 gols": 1.2, "Ambos marcam: sim": 1.9, "{F} marca": 1.1, "Handicap {F} -1.5": 2.1, "Handicap {C} +1.5": 1.7 });
    expect(lista[0]!.mercados!["Mais de 2.25 gols"]).toBeUndefined();
  });
  it("lê os nomes atuais da 99play (Vencedor do encontro, Total de gols)", () => {
    const o = lerEvento99({ id: 2, competitors: [{ name: "Villarreal" }, { name: "Sabah FC" }], markets: [
      { name: "Vencedor do encontro", odds: [{ label: "Villarreal", price: 1.17 }, { label: "Empate", price: 7 }, { label: "Sabah FC", price: 10 }] },
      { name: "Total de gols", odds: [{ label: "Mais de 4,5", price: 2.17 }, { label: "Menos de 4,5", price: 1.57 }] },
    ] })!;
    expect(o).toMatchObject({ um: 1.17, empate: 7, dois: 10 });
    expect(o.mercados).toMatchObject({ "Vitória {C}": 1.17, "Vitória {F}": 10, "Mais de 4.5 gols": 2.17, "Menos de 4.5 gols": 1.57 });
  });
  it("encontra o jogo mesmo com nomes diferentes", () => {
    expect(oddsDoJogo(lista, "Plzen", "Benfica")?.um).toBe(5.5);
    expect(oddsDoJogo(lista, "Plzen", "Porto")).toBeNull();
  });
});
describe("link da 99play", () => {
  it("abre a partida correspondente à oportunidade", () => {
    expect(linkEvento99(18305474)).toBe("https://99play.io/sports?bt-path=%2Fupcoming#/event/18305474");
  });
});
describe("EV+", () => {
  it("calcula EV+ em todos os mercados com odd, só com chance de 70%+", () => {
    const r = oportunidadesEV([{ id: 1, casa: "Plzen", fora: "Benfica", percent: { casa: 10, empate: 10, fora: 80 },
      mercados: [{ nome: "Menos de 4.5 gols", prob: 90 }, { nome: "Ambos marcam: sim", prob: 60 }], principais: [{ nome: "Benfica marca", prob: 85 }] }], lista);
    expect(r.map((x) => [x.resultado, x.ev])).toEqual([["Menos de 4.5 gols", 8], ["Vitória Benfica", 7]]);
    expect(r.every((x) => x.eventoId === 1)).toBe(true);
  });
  it("inclui chance ajustada de 70% e descarta 69%; exige EV de 5% ou mais", () => {
    // Odd 1,55 para o Benfica: ~72% × 1,55 = EV +11%.
    const l2 = [lerEvento99({ ...ev, markets: [{ name: "1x2", odds: [{ label: "Viktoria Plzen", price: 5.5 }, { label: "Empate", price: 4.5 }, { label: "Benfica", price: 1.55 }] }] })!];
    const j = (id: number, p: number) => ({ id, casa: "Plzen", fora: "Benfica", percent: { casa: 0, empate: 0, fora: p } });
    expect(oportunidadesEV([j(1, 73), j(2, 71)], l2).every((x) => x.prob >= 70 && x.ev >= 5)).toBe(true);
    expect(oportunidadesEV([j(1, 79)], l2).length).toBe(1);
    expect(oportunidadesEV([j(1, 79)], l2)[0]!.ev).toBeGreaterThanOrEqual(5);
    // Com a odd 1,45, 70% dá EV de ~1%: fica de fora.
    expect(oportunidadesEV([j(1, 73)], lista)).toEqual([]);
  });
});

describe("jogo certo na 99play", () => {
  it("prefere o jogo com mais palavras fortes e não confunde times com nome comum", async () => {
    const { oddsDoJogoPontuado: oddsDoJogo } = await import("./odds-99play");
    const l = [{ casa: "Real Sociedad", fora: "Atlético Madrid", id: 1 }, { casa: "Real Madrid", fora: "Atlético Bilbao", id: 2 }, { casa: "Manchester United", fora: "Chelsea", id: 3 }, { casa: "Atlético Mineiro", fora: "Bahia", id: 4 }];
    expect(oddsDoJogo(l, "Real Madrid", "Atletico Bilbao")?.id).toBe(2);
    expect(oddsDoJogo(l, "Real Madrid", "Chelsea")).toBeNull();
    expect(oddsDoJogo(l, "Manchester City", "Chelsea")).toBeNull();
    expect(oddsDoJogo(l, "Atletico-MG", "Bahia")?.id).toBe(4);
  });
});
