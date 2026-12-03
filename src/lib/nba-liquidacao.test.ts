import { describe, expect, it } from "vitest";
import { liquidarApostaNBA, liquidarMercadoNBA } from "./nba-liquidacao";
import type { BoxscoreCompactoNBA } from "./nba-jogadores";

const l = (pts: number, reb = 0, ast = 0, tres = 0) => ({ jogo: "9", hora: "", min: 30, pts, reb, ast, tres });
const box: BoxscoreCompactoNBA = { id: "401000009", hora: "", nomes: { "1": "Atlanta Hawks", "2": "Boston Celtics" }, times: {
  "1": [{ id: "a", nome: "Jalen Johnson", linha: l(18, 11, 9, 2) }, { id: "b", nome: "Trae Young", linha: l(92) }],
  "2": [{ id: "c", nome: "Jayson Tatum", linha: l(105, 8, 4, 3) }],
} };
// Hawks 110 × 105 Celtics · total 215

describe("conferência automática NBA", () => {
  it("jogador: linha batida, não batida e não jogou", () => {
    expect(liquidarMercadoNBA("Jalen Johnson · 15+ pontos", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Jalen Johnson: 10+ assistências", box)).toBe("perdeu");
    expect(liquidarMercadoNBA("Jayson Tatum · 3+ cestas de 3", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Fulano de Tal · 10+ pontos", box)).toBe("anulada");
  });
  it("pontos do time, total e vencedor", () => {
    expect(liquidarMercadoNBA("Atlanta Hawks: mais de 105.5 pontos", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Boston Celtics: mais de 105.5 pontos", box)).toBe("perdeu");
    expect(liquidarMercadoNBA("Mais de 210.5 pontos", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Total do jogo: menos de 210.5 pontos", box)).toBe("perdeu");
    expect(liquidarMercadoNBA("Vitória Atlanta Hawks", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Vitória Boston Celtics", box)).toBe("perdeu");
  });
  it("mercado desconhecido fica para conferir à mão", () => {
    expect(liquidarMercadoNBA("Handicap asiático -5", box)).toBeNull();
    expect(liquidarMercadoNBA("Miami Heat: mais de 100.5 pontos", box)).toBeNull();
  });
  it("aposta: perna perdida derruba; falta jogo, fica pendente; anulada na múltipla fica à mão", () => {
    const m = new Map([[401000009, box]]);
    expect(liquidarApostaNBA([{ fixture_id: 401000009, mercado: "Jalen Johnson · 15+ pontos" }, { fixture_id: 401000009, mercado: "Mais de 210.5 pontos" }], m)).toBe("ganhou");
    expect(liquidarApostaNBA([{ fixture_id: 401000009, mercado: "Jalen Johnson · 25+ pontos" }, { fixture_id: 401000010, mercado: "Mais de 210.5 pontos" }], m)).toBe("perdeu");
    expect(liquidarApostaNBA([{ fixture_id: 401000009, mercado: "Jalen Johnson · 15+ pontos" }, { fixture_id: 401000010, mercado: "Mais de 210.5 pontos" }], m)).toBeNull();
    expect(liquidarApostaNBA([{ fixture_id: 401000009, mercado: "Fulano · 10+ pontos" }], m)).toBe("anulada");
    expect(liquidarApostaNBA([{ fixture_id: 401000009, mercado: "Fulano · 10+ pontos" }, { fixture_id: 401000009, mercado: "Mais de 210.5 pontos" }], m)).toBeNull();
  });
});

import { datasPlacarNBA } from "./nba-historico";
describe("datas do placar", () => {
  it("jogo depois da meia-noite de Brasília inclui a data dos EUA", () => {
    expect(datasPlacarNBA("2026-12-02T03:30:00Z")).toEqual(["2026-12-01", "2026-12-02"]); // 22:30 em NY, 00:30 em Brasília
    expect(datasPlacarNBA("2026-12-02T00:00:00Z")).toEqual(["2026-12-01"]);
  });
});

describe("mercados combinados de jogador", () => {
  const box = { id: "1", hora: "2026-12-01T00:00:00Z", times: { "1": [{ id: "10", nome: "Jalen Johnson", linha: { jogo: "1", hora: "", min: 34, pts: 18, reb: 11, ast: 9, tres: 2 } }] } };
  it("confere pontos + rebotes, pontos + assistências, rebotes + assistências e PRA", () => {
    expect(liquidarMercadoNBA("Jalen Johnson · 28+ pontos + rebotes", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Jalen Johnson · 28+ pontos + assistências", box)).toBe("perdeu");
    expect(liquidarMercadoNBA("Jalen Johnson: 20+ rebotes + assistências", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Jalen Johnson · 38+ pontos + rebotes + assistências", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Jalen Johnson · 39+ pontos + rebotes + assistências", box)).toBe("perdeu");
  });
});
