import { describe, expect, it } from "vitest";
import { acertouEspecial, mercadosEscanteiosCartoes, mercadosPrimeiroTempo, resumirEspeciais } from "./futebol-especiais";
import { lerEvento99, tipoTotalEspecial } from "./odds-99play";

describe("mercados especiais do futebol", () => {
  it("1º tempo por Poisson com 45% dos gols", () => {
    const m = mercadosPrimeiroTempo(1.5, 1.1); // λ = 1,17
    expect(m.find((x) => x.nome === "1º tempo: Mais de 0.5 gols")!.prob).toBe(69);
    expect(m.find((x) => x.nome === "1º tempo: Menos de 1.5 gols")!.prob).toBeCloseTo(67.4, 0);
  });
  it("resume escanteios e cartões dos jogos do time", () => {
    const r = resumirEspeciais(1, [{ "1": { esc: 6, cart: 2 }, "9": { esc: 4, cart: 3 } }, { "1": { esc: 8, cart: 1 }, "7": { esc: 2, cart: 1 } }]);
    expect(r).toEqual({ jogos: 2, escFeitos: 7, escSofridos: 3, cartFeitos: 1.5, cartRival: 2 });
  });
  it("escanteios e cartões precisam de 5 jogos de cada time", () => {
    const t = { jogos: 8, escFeitos: 6, escSofridos: 4, cartFeitos: 2, cartRival: 2 };
    const m = mercadosEscanteiosCartoes(t, t); // esc 10, cartões 4
    expect(m.find((x) => x.nome === "Escanteios: Mais de 9.5")!.prob).toBeGreaterThan(50);
    expect(m.find((x) => x.nome === "Escanteios: Mais de 6.5")!.prob).toBeGreaterThan(80);
    expect(m.find((x) => x.nome === "Cartões: Menos de 6.5")!.prob).toBeGreaterThan(80);
    expect(mercadosEscanteiosCartoes({ ...t, jogos: 4 }, t)).toEqual([]);
  });
  it("confere pelo resultado", () => {
    expect(acertouEspecial("1º tempo: Mais de 0.5 gols", { gc1t: 0, gf1t: 1 })).toBe(true);
    expect(acertouEspecial("Escanteios: Mais de 9.5", { escanteios: 9 })).toBe(false);
    expect(acertouEspecial("Cartões: Menos de 5.5", { cartoes: 4 })).toBe(true);
    expect(acertouEspecial("Cartões: Menos de 5.5", {})).toBeNull();
    expect(acertouEspecial("Mais de 2.5 gols", { gc1t: 1, gf1t: 1 })).toBeNull();
  });
  it("lê os mercados da 99play com tolerância", () => {
    expect(tipoTotalEspecial("1º Tempo - Total", "Flamengo", "Palmeiras")).toBe("1t");
    expect(tipoTotalEspecial("Total de escanteios", "Flamengo", "Palmeiras")).toBe("esc");
    expect(tipoTotalEspecial("Cartões - Total", "Flamengo", "Palmeiras")).toBe("car");
    expect(tipoTotalEspecial("Flamengo total de escanteios", "Flamengo", "Palmeiras")).toBeNull();
    expect(tipoTotalEspecial("Escanteios - 1º tempo", "Flamengo", "Palmeiras")).toBeNull();
    expect(tipoTotalEspecial("Handicap de escanteios", "Flamengo", "Palmeiras")).toBeNull();
    const o = lerEvento99({ id: 1, competitors: [{ name: "Flamengo" }, { name: "Palmeiras" }], markets: [
      { name: "Total de escanteios", odds: [{ label: "Mais de 8,5", price: 1.6 }, { label: "Menos de 8,5", price: 2.2 }] },
      { name: "1º Tempo - Total", odds: [{ label: "Mais de 0,5", price: 1.35 }] },
    ] })!;
    expect(o.mercados).toMatchObject({ "Escanteios: Mais de 8.5": 1.6, "Escanteios: Menos de 8.5": 2.2, "1º tempo: Mais de 0.5 gols": 1.35 });
  });
});
