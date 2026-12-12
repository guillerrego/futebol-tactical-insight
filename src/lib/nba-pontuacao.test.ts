import { describe, it, expect } from "vitest";
import { pontuacaoDoTime, temporadaNBA } from "./nba-pontuacao";
import { impactoDesfalquesNBA } from "./nba-pontuacao";

const p = (feitos: number, dia: number, adversario = "X") => ({ id: String(dia), hora: `2026-11-${String(dia).padStart(2, "0")}T00:00:00Z`, adversario, casa: dia % 2 === 0, feitos, sofridos: 100 });

describe("menor e maior pontuação da temporada", () => {
  it("acha o menor, o maior e a média", () => {
    const r = pontuacaoDoTime([p(110, 6), p(98, 5, "Celtics"), p(131, 4, "Lakers"), p(98, 3), p(120, 2)]);
    expect(r.jogos).toBe(5);
    expect(r.media).toBe(111.4);
    expect(r.menor).toMatchObject({ pontos: 98, adversario: "Celtics" }); // empate: o mais recente
    expect(r.maior).toMatchObject({ pontos: 131, adversario: "Lakers" });
  });
  it("sem jogos", () => {
    expect(pontuacaoDoTime([])).toEqual({ jogos: 0, media: 0, menor: null, maior: null });
  });
  it("temporada da ESPN", () => {
    expect(temporadaNBA("2026-12-07T00:00:00Z")).toBe(2027);
  });
});

import { estiloTimesNBA, lerStatsTimeNBA } from "./nba-pontuacao";
describe("jeito de jogar (ritmo)", () => {
  it("lê as médias da ESPN e compara com a liga", () => {
    const st = lerStatsTimeNBA({ results: { stats: { categories: [{ stats: [{ name: "avgFieldGoalsAttempted", value: 87.8 }, { name: "avgFreeThrowsAttempted", value: 23.2 }, { name: "avgPoints", value: 115.5 }] }, { stats: [{ name: "avgOffensiveRebounds", value: 13.5 }, { name: "avgTurnovers", value: 13.9 }, { name: "avgThreePointFieldGoalsAttempted", value: 35 }] }] } } });
    expect(st).toMatchObject({ fga: 87.8, tpa: 35 });
    const s = (fga: number) => ({ fga, fta: 20, oreb: 10, tov: 14, pts: 112, tpa: 35 });
    const e = estiloTimesNBA(new Map([["a", s(95)], ["b", s(88)], ["c", s(82)]]));
    expect(e.get("a")!.ritmo).toBe("alto");
    expect(e.get("b")!.ritmo).toBe("médio");
    expect(e.get("c")!.ritmo).toBe("baixo");
    expect(e.get("a")!.posses).toBe(107.8);
    expect(lerStatsTimeNBA({})).toBeNull();
  });
});

import { projecaoJogoNBA, chanceMaisNBA, type PontuacaoTimeNBA } from "./nba-pontuacao";
describe("calculadora de pontos da partida", () => {
  const time = (id: string, posses: number, pontos100: number, sofridos: number, menor = 200, maior = 270, desvio = 18): PontuacaoTimeNBA => ({
    id, nome: id, sigla: id, jogos: 20, media: 0, menor: null, maior: null, sofridos,
    estilo: { posses, ritmo: "médio", pontos100, eficiencia: "médio", tres: 40, chuteDe3: "médio" }, totais: { media: 0, menor, maior, desvio } });
  it("ritmo e eficiência dão o total esperado", () => {
    const a = time("a", 102, 116, 114), b = time("b", 98, 112, 110);
    const p = projecaoJogoNBA(a, b, [a, b], 225.5)!;
    expect(p.posses).toBe(100);
    expect(p.total).toBeGreaterThan(220);
    expect(p.total).toBeLessThan(235);
    expect(p.pontosCasa).toBeGreaterThan(p.pontosFora);
    expect(p.desvioFaixa).toBe(17.5);
    expect(p.linhas.some((l) => l.linha === 225.5)).toBe(true);
    const l = p.linhas.find((x) => x.linha === 225.5)!;
    expect(l.mais + l.menos).toBeCloseTo(100, 0);
  });
  it("probabilidade pela curva normal", () => {
    expect(chanceMaisNBA(228, 18, 215.5)).toBeCloseTo(75.6, 0);
    expect(chanceMaisNBA(228, 18, 228.5)).toBeCloseTo(48.9, 0);
  });
  it("sem dados de ritmo não calcula", () => {
    const semEstilo = time("a", 100, 110, 110);
    delete semEstilo.estilo;
    expect(projecaoJogoNBA(semEstilo, time("b", 100, 110, 110), [])).toBeNull();
  });
});

import { conferirCalculadora, palpiteCalculadora, resumoCalculadora } from "./nba-pontuacao";
describe("acerto da calculadora", () => {
  const base = { id: "1", data: "2026-12-10", hora: "2026-12-11T00:00:00Z", jogo: "A @ B", esperado: 230, desvio: 18 };
  it("indica o lado de maior chance na linha da casa e confere", () => {
    const p = palpiteCalculadora(base, { linha: 222.5, mais: 1.9, menos: 1.9 });
    expect(p).toMatchObject({ lado: "mais", odd: 1.9 });
    expect(p.chance!).toBeGreaterThan(60);
    expect(conferirCalculadora(p, 240)).toMatchObject({ ok: true, total: 240 });
    expect(conferirCalculadora(p, 210).ok).toBe(false);
    expect(palpiteCalculadora(base).lado).toBeUndefined();
  });
  it("resume erro, faixa e lucro", () => {
    const p = palpiteCalculadora(base, { linha: 222.5, mais: 1.9, menos: 1.9 });
    const r = resumoCalculadora([conferirCalculadora(p, 240), conferirCalculadora(p, 210), { ...p }]);
    expect(r).toMatchObject({ jogos: 2, erroMedio: 15, dentroDesvio: 50, pendentes: 1 });
    expect(r.todos).toMatchObject({ palpites: 2, acertos: 1, lucro: -0.1 });
  });
});

import { melhoresLinhas } from "./nba-pontuacao";
describe("maior chance de mais e de menos", () => {
  it("escolhe a linha de maior chance de cada lado com odd 1,40+", () => {
    const r = melhoresLinhas(230, 18, [{ linha: 226.5, mais: 1.9, menos: 1.9 }, { linha: 216.5, mais: 1.3, menos: 3.2 }, { linha: 220.5, mais: 1.45, menos: 2.6 }, { linha: 240.5, mais: 2.8, menos: 1.42 }]);
    expect(r.melhorMais!.linha).toBe(220.5); // 216,5 tem mais chance, mas odd 1,30
    expect(r.melhorMenos!.linha).toBe(240.5);
    expect(r.melhorMais!.chance).toBeGreaterThan(65);
  });
});

import { desvioTimeNBA, linhasTimeNBA } from "./nba-pontuacao";
describe("pontos de cada time na calculadora", () => {
  it("variação do time entre 9 e 16 e linhas em volta do esperado", () => {
    expect(desvioTimeNBA({ id: "a", nome: "A", sigla: "A", jogos: 0, media: 0, menor: null, maior: null })).toBe(12);
    const l = linhasTimeNBA(114.3, 12, 110.5);
    expect(l.map((x) => x.linha)).toEqual([108.5, 110.5, 111.5, 114.5, 117.5, 120.5]);
    const x = l.find((y) => y.linha === 110.5)!;
    expect(x.mais).toBeGreaterThan(60);
    expect(x.mais + x.menos).toBeCloseTo(100, 0);
  });
});

describe("desfalques na calculadora", () => {
  const jog = [{ id: "1", nome: "Estrela", jogos: [{ jogo: "a", pts: 30, min: 36 }, { jogo: "b", pts: 20, min: 34 }] },
    { id: "2", nome: "Machucado antigo", jogos: [{ jogo: "x", pts: 20, min: 30 }] }];
  it("tira 50% da média de quem está fora e não conta quem já não jogava", () => {
    const r = impactoDesfalquesNBA(jog, [{ id: "1", nome: "Estrela", status: "Fora", confirmado: true }, { id: "2", nome: "Machucado antigo", status: "Fora", confirmado: true }], ["a", "b"]);
    expect(r.perda).toBe(12.5);
    expect(r.lista.map((x) => x.nome)).toEqual(["Estrela"]);
  });
  it("dúvida conta metade", () => {
    expect(impactoDesfalquesNBA(jog, [{ id: "1", nome: "Estrela", status: "Dúvida", confirmado: false }], ["a", "b"]).perda).toBe(6.3);
  });
});
