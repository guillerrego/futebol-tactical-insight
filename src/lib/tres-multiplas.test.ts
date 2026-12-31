import { describe, expect, it } from "bun:test";
import { cenarioTres, montarTresMultiplas, resumoTres, type CandidatoDia } from "./palpites-dia";

const hora = new Date(Date.now() + 3 * 3600_000).toISOString();
const c = (fixture: number, odd: number, chance: number, esporte: "futebol" | "nba" = "futebol"): CandidatoDia =>
  ({ esporte, fixture, jogo: `J${fixture}`, hora, mercado: `M${fixture}`, chance, odd, ev: ((chance / 100) * odd - 1) * 100 });

describe("3 múltiplas", () => {
  it("monta 3 múltiplas na faixa 1,75–2,30 sem repetir jogo", () => {
    const cands = [c(1, 1.35, 80), c(2, 1.4, 78), c(3, 1.3, 82), c(4, 1.45, 75), c(5, 1.38, 77, "nba"), c(6, 1.42, 76), c(7, 1.33, 79), c(8, 1.36, 78)];
    const ms = montarTresMultiplas(cands);
    expect(ms.length).toBe(3);
    const jogos = ms.flatMap((m) => m.pernas.map((p) => `${p.esporte}:${p.fixture}`));
    expect(new Set(jogos).size).toBe(jogos.length);
    for (const m of ms) { expect(m.odd).toBeGreaterThanOrEqual(1.75); expect(m.odd).toBeLessThanOrEqual(2.3); }
  });
  it("cenário: 2 de 3 com odd 2 dá lucro", () => {
    const r = cenarioTres([{ odd: 2, chance: 50 }, { odd: 2, chance: 50 }, { odd: 2, chance: 50 }])!;
    expect(r.chanceLucro).toBeCloseTo(50, 0);
    expect(r.chancePerderTudo).toBeCloseTo(12.5, 0);
  });
  it("resumo conta dias no lucro", () => {
    const r = resumoTres([{ data: "2026-12-14", multiplas: [{ odd: 2, chance: 50, resultado: "ganhou" }, { odd: 2, chance: 50, resultado: "ganhou" }, { odd: 2, chance: 50, resultado: "perdeu" }] }] as never);
    expect(r.ganhas).toBe(2); expect(r.lucro).toBeCloseTo(1, 2); expect(r.diasLucro).toBe(1);
  });
});

import { montarMultiplaAlta } from "./palpites-dia";
describe("múltipla odd 7,5+", () => {
  it("3 jogos diferentes, odd total 7,5–12, evitando jogos já usados quando dá", () => {
    const cands = [c(1, 2.0, 55), c(2, 2.1, 52), c(3, 1.95, 56), c(4, 2.2, 50), c(1, 1.7, 65), c(5, 2.05, 54)];
    const m = montarMultiplaAlta(cands, new Set(["futebol:1"]))!;
    expect(m.pernas.length).toBe(3);
    expect(new Set(m.pernas.map((p) => p.fixture)).size).toBe(3);
    expect(m.pernas.some((p) => p.fixture === 1)).toBe(false);
    expect(m.odd).toBeGreaterThanOrEqual(7.5);
    expect(m.odd).toBeLessThanOrEqual(12);
  });
  it("sem combinação na faixa, devolve null", () => {
    expect(montarMultiplaAlta([c(1, 1.7, 60), c(2, 1.7, 60), c(3, 1.7, 60)])).toBeNull();
  });
});

import { cenarioCobertura, cenarioDuplas, coberturasDaAlta, duplasDaMultipla, tipoCobertura, valoresCobertura } from "./palpites-dia";
describe("cobertura da odd 7,5+", () => {
  const f = (mercado: string, odd = 2, chance = 50): CandidatoDia => ({ esporte: "futebol", fixture: 9, jogo: "Flamengo × Vasco", hora, mercado, chance, odd, ev: 0 });
  const n = (mercado: string, odd = 2, chance = 50): CandidatoDia => ({ esporte: "nba", fixture: 7, jogo: "Boston Celtics @ Miami Heat", hora, mercado, chance, odd, ev: 0 });
  it("reconhece total e parcial", () => {
    expect(tipoCobertura(f("Mais de 2.5 gols"), f("Menos de 2.5 gols"))).toBe("total");
    expect(tipoCobertura(f("Mais de 2.5 gols"), f("Menos de 1.5 gols"))).toBe("parcial");
    expect(tipoCobertura(f("Mais de 2.5 gols"), f("Menos de 3.5 gols"))).toBe("total");
    expect(tipoCobertura(f("Mais de 2.5 gols"), f("Mais de 1.5 gols"))).toBeNull();
    expect(tipoCobertura(n("Mais de 220.5 pontos"), n("Menos de 220.5 pontos"))).toBe("total");
    expect(tipoCobertura(n("Vitória Miami Heat"), n("Vitória Boston Celtics"))).toBe("total");
    expect(tipoCobertura(n("Handicap Miami Heat -5.5"), n("Vitória Boston Celtics"))).toBe("parcial");
  });
  it("escolhe uma cobertura por perna, preferindo a total", () => {
    const alta = { tipo: "multipla" as const, pernas: [f("Mais de 2.5 gols", 2, 55)], odd: 8, chance: 15 };
    const cs = coberturasDaAlta(alta, [f("Menos de 1.5 gols", 3.5, 25), f("Menos de 2.5 gols", 1.9, 45)]);
    expect(cs[0]!.tipo).toBe("total");
    expect(cs[0]!.aposta.mercado).toBe("Menos de 2.5 gols");
  });
  it("valores recuperam a fração pedida quando cai 1 jogo", () => {
    const v = valoresCobertura(10, [2, 2, 2], 0.5)!;
    const total = 10 + v.reduce((s, x) => s + x, 0);
    expect(v[0]! * 2).toBeCloseTo(0.5 * total, 1);
    expect(valoresCobertura(10, [2, 2, 2], 1)).toBeNull();
  });
  it("cenário: cobertura total reduz a chance de perder tudo", () => {
    const alta = { odd: 8, pernas: [{ chance: 55, mercado: "A" }, { chance: 55, mercado: "B" }, { chance: 55, mercado: "C" }] };
    const sem = cenarioCobertura(alta, 10, []);
    const v = valoresCobertura(10, [2, 2, 2], 0.5)!;
    const com = cenarioCobertura(alta, 10, ["A", "B", "C"].map((p, i) => ({ perna: p, tipo: "total" as const, odd: 2, chance: 45, valor: v[i]! })));
    expect(com.chancePerderTudo).toBeLessThan(sem.chancePerderTudo);
    expect(com.chancePerderTudo).toBe(0);
  });
});

describe("duplas de cobertura (2 de 3)", () => {
  it("com odd 2 em cada jogo, recuperar 100% empata quando cai 1 jogo", () => {
    const alta = { odd: 8, pernas: [{ chance: 55, mercado: "A", odd: 2, jogo: "a" }, { chance: 55, mercado: "B", odd: 2, jogo: "b" }, { chance: 55, mercado: "C", odd: 2, jogo: "c" }] };
    const ds = duplasDaMultipla(alta);
    expect(ds.map((d) => d.odd)).toEqual([4, 4, 4]);
    const v = valoresCobertura(10, ds.map((d) => d.odd), 1)!;
    expect(v[0]).toBeCloseTo(10, 1);
    const c = cenarioDuplas(alta, 10, ds.map((d, i) => ({ ...d, valor: v[i]! })));
    expect(c.gasto).toBeCloseTo(40, 0);
    expect(c.seTudoBater).toBeCloseTo(80 + 120 - 40, 0);
    expect(c.chancePrejuizo).toBeCloseTo(100 - (0.55 ** 3 + 3 * 0.55 ** 2 * 0.45) * 100 - 0, 0);
  });
});

import { chancesPelasOdds, REGRA_ALTA_ODDS } from "./palpites-dia";
describe("múltipla só pelas odds", () => {
  const f = (fixture: number, mercado: string, odd: number): CandidatoDia => ({ esporte: "futebol", fixture, jogo: "Flamengo × Vasco", hora, mercado, chance: 99, odd, ev: 0 });
  it("tira a margem com o lado oposto e com o 1x2", () => {
    const r = chancesPelasOdds([f(1, "Mais de 2.5 gols", 1.9), f(1, "Menos de 2.5 gols", 1.9), f(1, "Vitória Flamengo", 2), f(1, "Empate", 3.4), f(1, "Vitória Vasco", 4), f(1, "Ambos marcam: sim", 1.8)]);
    expect(r.find((x) => x.mercado === "Mais de 2.5 gols")!.chance).toBe(50);
    const v = r.find((x) => x.mercado === "Vitória Flamengo")!.chance;
    expect(v).toBeCloseTo(100 * 0.5 / (0.5 + 1 / 3.4 + 0.25), 0);
    expect(r.find((x) => x.mercado === "Ambos marcam: sim")!.chance).toBeCloseTo(100 / 1.8 / 1.06, 0);
  });
  it("monta 3 jogos odd 7,5+ sem olhar o modelo", () => {
    const cs = chancesPelasOdds([f(1, "Mais de 2.5 gols", 2.0), f(1, "Menos de 2.5 gols", 1.85), f(2, "Mais de 2.5 gols", 2.1), f(2, "Menos de 2.5 gols", 1.75), f(3, "Mais de 2.5 gols", 1.95), f(3, "Menos de 2.5 gols", 1.9)]);
    const m = montarMultiplaAlta(cs, new Set(), REGRA_ALTA_ODDS)!;
    expect(m.pernas.length).toBe(3);
    expect(m.odd).toBeGreaterThanOrEqual(7.5);
  });
});

import { cenarioEspelho, espelhoDaAlta } from "./palpites-dia";
describe("múltipla espelho (exemplo do usuário)", () => {
  const g = (mercado: string, odd: number, chance: number): CandidatoDia => ({ esporte: "futebol", fixture: 1, jogo: "Girona × Alavés", hora, mercado, chance, odd, ev: 0 });
  const n1 = (mercado: string, odd: number, chance: number): CandidatoDia => ({ esporte: "nba", fixture: 11, jogo: "San Antonio Spurs @ Cleveland Cavaliers", hora, mercado, chance, odd, ev: 0 });
  const n2 = (mercado: string, odd: number, chance: number): CandidatoDia => ({ esporte: "nba", fixture: 12, jogo: "Denver Nuggets @ Portland Trail Blazers", hora, mercado, chance, odd, ev: 0 });
  it("vira o jogo de futebol e afrouxa as linhas da NBA", () => {
    const alta = { tipo: "multipla" as const, pernas: [n1("Menos de 223.5 pontos", 1.86, 60.2), n2("Menos de 234.5 pontos", 1.86, 66.7), g("Vitória Alavés", 2.42, 38.3)], odd: 8.37, chance: 15.4 };
    const cands = [n1("Menos de 229.5 pontos", 1.55, 74.2), n2("Menos de 240.5 pontos", 1.55, 75.6), g("Girona ou empate", 1.5, 61.7), g("Vitória Girona", 2.9, 33)];
    const e = espelhoDaAlta(alta, cands)!;
    expect(e.virada).toBe(2);
    expect(e.pernas.map((x) => x.mercado)).toEqual(["Menos de 229.5 pontos", "Menos de 240.5 pontos", "Girona ou empate"]);
    const c = cenarioEspelho(alta, e, 10, 10);
    expect(c.chancePerderTudo).toBeCloseTo(50, 0);
  });
});

import { contrarioDaPerna, pernaQueFalta, travarLucro } from "./palpites-dia";
describe("travar o lucro", () => {
  it("exemplo: falta o jogo dos Blazers, principal paga 84,80", () => {
    const r = travarLucro(84.8, 20, 1.95);
    expect(r.aposta).toBeCloseTo(43.49, 1);
    expect(r.lucro).toBeCloseTo(84.8 - 20 - 43.49, 1);
  });
  it("só acha a perna que falta quando as outras ganharam e ela não começou", () => {
    const fut = new Date(Date.now() + 3600_000).toISOString();
    expect(pernaQueFalta([{ hora: fut, resultado: "ganhou" }, { hora: fut, resultado: null }])).not.toBeNull();
    expect(pernaQueFalta([{ hora: fut, resultado: "perdeu" }, { hora: fut, resultado: null }])).toBeNull();
    expect(pernaQueFalta([{ hora: fut, resultado: null }, { hora: fut, resultado: null }])).toBeNull();
  });
  it("contrário da perna", () => {
    const n = (mercado: string, odd: number): CandidatoDia => ({ esporte: "nba", fixture: 12, jogo: "Denver Nuggets @ Portland Trail Blazers", hora, mercado, chance: 50, odd, ev: 0 });
    expect(contrarioDaPerna(n("Menos de 234.5 pontos", 1.86), [n("Mais de 234.5 pontos", 1.95), n("Mais de 230.5 pontos", 1.7)])!.mercado).toBe("Mais de 234.5 pontos");
  });
});

import { montarAltaMelhorCasa, semParImpar } from "./palpites-dia";
describe("7,5+ na melhor casa (30/12/2026)", () => {
  const c = (fixture: number, mercado: string, chance: number, odd: number) => ({ esporte: "futebol" as const, fixture, jogo: `A${fixture} × B${fixture}`, hora: "2099-01-01T00:00:00Z", mercado, chance, odd, ev: Math.round((chance / 100 * odd - 1) * 100) });
  it("sem par/ímpar", () => {
    expect(semParImpar([c(1, "Gols: ímpar", 60, 2), c(1, "Gols: par", 60, 2), c(1, "Mais de 2.5 gols", 60, 2)]).map((x) => x.mercado)).toEqual(["Mais de 2.5 gols"]);
  });
  it("escolhe a casa em que as 3 pernas dão mais chance", () => {
    // Na 99play só fecha 7,5 com pernas de chance menor; na 1win as pernas de 62% já chegam lá.
    const cands = [c(1, "x1", 62, 1.85), c(2, "x2", 62, 1.85), c(3, "x3", 62, 1.85), c(4, "y4", 50, 2.1), c(5, "y5", 50, 2.1), c(6, "y6", 50, 2.1)];
    const odds = cands.map((x) => ({ velvet: null, w1: x.chance === 62 ? 2.0 : null }));
    const m = montarAltaMelhorCasa(cands, odds);
    expect(m?.casa).toBe("1win");
    expect(m?.odd).toBe(8);
    expect(m?.pernas.map((p) => p.mercado)).toEqual(["x1", "x2", "x3"]);
  });
});

import { cenarioCruzadas } from "./palpites-dia";
describe("proteção cruzada (31/12/2026)", () => {
  it("se cai um jogo e a linha segura do outro bate, a proteção paga", () => {
    const alta = { odd: 7.6, pernas: [{ chance: 55 }, { chance: 55 }, { chance: 55 }] };
    const prots = [0, 1, 2].map((k) => ({ vira: k, segura: (k + 1) % 3, odd: 1.85 * 1.25, valor: 4, chanceContrario: 45, chanceSegura: 80, contrarioTotal: true }));
    const sem = cenarioCruzadas(alta, 10, []), com = cenarioCruzadas(alta, 10, prots);
    expect(com.gasto).toBe(22);
    expect(com.chancePerderTudo).toBeLessThan(sem.chancePerderTudo);
    expect(sem.chancePerderTudo).toBeCloseTo(100 - 16.6, 0);
  });
});
