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
  it("lê os mercados da 99play pelos nomes exatos", () => {
    expect(tipoTotalEspecial("1º tempo - total de gols", "Flamengo", "Palmeiras")).toBe("1t");
    expect(tipoTotalEspecial("Total de escanteios", "Flamengo", "Palmeiras")).toBe("esc");
    expect(tipoTotalEspecial("Total cartões", "Flamengo", "Palmeiras")).toBe("car");
    expect(tipoTotalEspecial("Mais/Menos Total de escanteios até 15:00?", "Flamengo", "Palmeiras")).toBeNull();
    expect(tipoTotalEspecial("Flamengo - Total de escanteios", "Flamengo", "Palmeiras")).toBeNull();
    expect(tipoTotalEspecial("1º tempo - total de escanteios", "Flamengo", "Palmeiras")).toBeNull();
    expect(tipoTotalEspecial("1º tempo - total cartões", "Flamengo", "Palmeiras")).toBeNull();
    const o = lerEvento99({ id: 1, competitors: [{ name: "Flamengo" }, { name: "Palmeiras" }], markets: [
      { name: "Mais/Menos Total de escanteios até 15:00?", odds: [{ label: "Mais de 1,5", price: 2.13 }] },
      { name: "Total de escanteios", odds: [{ label: "Mais de 8,5", price: 1.6 }, { label: "Menos de 8,5", price: 2.2 }] },
      { name: "1º tempo - total de gols", odds: [{ label: "Mais de 0,5", price: 1.35 }] },
    ] })!;
    expect(o.mercados).toMatchObject({ "Escanteios: Mais de 8.5": 1.6, "Escanteios: Menos de 8.5": 2.2, "1º tempo: Mais de 0.5 gols": 1.35 });
    expect(o.mercados!["Escanteios: Mais de 1.5"]).toBeUndefined();
  });
});

describe("escanteios no campeonato", () => {
  it("mínimo, máximo e média a favor, contra e total", async () => {
    const { resumoEscanteiosTime, previsaoEscanteios } = await import("./futebol-especiais");
    const r = resumoEscanteiosTime(1, [{ "1": { esc: 2, cart: 0 }, "5": { esc: 7, cart: 0 } }, { "1": { esc: 8, cart: 0 }, "6": { esc: 3, cart: 0 } }, { "1": { esc: 5, cart: 0 }, "7": { esc: 4, cart: 0 } }])!;
    expect(r.favor).toEqual({ min: 2, max: 8, media: 5 });
    expect(r.contra).toEqual({ min: 3, max: 7, media: 4.7 });
    expect(r.total).toEqual({ min: 9, max: 11, media: 9.7 });
    expect(r.acima["9.5"]).toBe(1);
    const p = previsaoEscanteios(r, r);
    expect(p.media).toBe(9.7);
    expect(p.linhas.find((l) => l.linha === 9.5)!.mais).toBeGreaterThan(50);
    expect(resumoEscanteiosTime(1, [])).toBeNull();
  });
});

describe("estilo de jogo nos escanteios", () => {
  it("quem finaliza muito contra quem cede muito ganha mais escanteios, com limite", async () => {
    const { fatorEstilo, escanteiosEsperados, resumirEspeciais } = await import("./futebol-especiais");
    expect(fatorEstilo(16, 14, 12)).toBeCloseTo(1.125, 2);
    expect(fatorEstilo(30, 30, 12)).toBe(1.15);
    expect(fatorEstilo(undefined, 14, 12)).toBe(1);
    const casa = { escFeitos: 6, escSofridos: 4, chutesFeitos: 16, chutesCedidos: 9 };
    const fora = { escFeitos: 4, escSofridos: 6, chutesFeitos: 9, chutesCedidos: 16 };
    const e = escanteiosEsperados(casa, fora); // média de chutes 12,5
    expect(e.fatorCasa).toBeGreaterThan(1);
    expect(e.fatorFora).toBeLessThan(1);
    expect(escanteiosEsperados({ escFeitos: 6, escSofridos: 4 }, { escFeitos: 4, escSofridos: 6 }).media).toBe(10);
    const r = resumirEspeciais(1, [1, 2, 3].map(() => ({ "1": { esc: 5, cart: 1, chutes: 15 }, "2": { esc: 3, cart: 2, chutes: 9 } })));
    expect(r).toMatchObject({ chutesFeitos: 15, chutesCedidos: 9 });
  });
});

describe("cartões na 99play", () => {
  it("leitura rígida (só odds acima de 2): primeiro mercado de cartões, sem pontos de cartão nem mercados de time", async () => {
    const { lerEvento99 } = await import("./odds-99play");
    const o = lerEvento99({ id: 1, competitors: [{ name: "Flamengo" }, { name: "Palmeiras" }], markets: [
      { name: "Total cartões", odds: [{ label: "Mais de 4,5", price: 1.9 }, { label: "Menos de 4,5", price: 1.85 }] },
      { name: "Total de cartões - pontos", odds: [{ label: "Mais de 45,5", price: 1.8 }] },
      { name: "Cartões asiáticos", odds: [{ label: "Mais de 4,5", price: 2.3 }] },
      { name: "Total de cartões - casa", odds: [{ label: "Mais de 4,5", price: 3.1 }] },
      { name: "Cartões - Total", odds: [{ label: "Mais de 4,5", price: 2.6 }] },
    ] })!;
    expect(o.mercadosEstritos!["Cartões: Mais de 4.5"]).toBe(1.9);
    expect(o.mercadosEstritos!["Cartões: Menos de 4.5"]).toBe(1.85);
    expect(o.mercadosEstritos!["Cartões: Mais de 45.5"]).toBeUndefined();
    expect(o.mercados!["Cartões: Mais de 4.5"]).toBe(1.9);
  });
});

describe("escanteios por linha", () => {
  it("chance de passar de uma linha pela média", async () => {
    const { chanceEscanteiosMais } = await import("./futebol-especiais");
    expect(chanceEscanteiosMais(10, 9.5)).toBeGreaterThan(50);
    expect(chanceEscanteiosMais(10, 12.5)).toBeLessThan(30);
  });
});

describe("linhas de escanteios fora do total do jogo", () => {
  it("ignora 'Mais de 1,5' e outras linhas baixas na leitura rígida", async () => {
    const { lerEvento99 } = await import("./odds-99play");
    const o = lerEvento99({ id: 1, competitors: [{ name: "Estoril" }, { name: "Vitória SC" }], markets: [
      { name: "Total de escanteios", odds: [{ label: "Mais de 1,5", price: 2.13 }, { label: "Mais de 9,5", price: 1.9 }, { label: "Menos de 9,5", price: 1.85 }] },
    ] })!;
    expect(o.mercadosEstritos!["Escanteios: Mais de 1.5"]).toBeUndefined();
    expect(o.mercadosEstritos!["Escanteios: Mais de 9.5"]).toBe(1.9);
  });
  it("descarta palpite quando a chance do app e a da odd discordam demais", async () => {
    const { candidatosFutebolDia } = await import("./palpites-dia");
    const jogos = [{ id: 1, hora: "2030-01-01T15:00:00Z", casa: "Estoril", fora: "Vitória SC", percent: { casa: 40, empate: 30, fora: 30 }, mercados: [{ nome: "Escanteios: Mais de 7.5", prob: 99 }] }];
    const odds = [{ eventoId: 1, casa: "Estoril", fora: "Vitória SC", um: 2.5, empate: 3.2, dois: 2.9, mercadosEstritos: { "Escanteios: Mais de 7.5": 2.13 } }];
    const r = candidatosFutebolDia(jogos, odds, (p) => p, 0, 15, true);
    expect(r.find((x) => x.mercado === "Escanteios: Mais de 7.5")).toBeUndefined();
  });
});
