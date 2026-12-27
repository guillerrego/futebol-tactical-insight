import { describe, expect, test } from "bun:test";
import { odd1winFut, odd1winNBA } from "./odds-1win";

describe("1win: nomes do app → odds guardadas", () => {
  const fut = { m: { "1": 4.75, X: 4.05, "2": 1.7, "1X": 2.2, X2: 1.18, "12": 1.22, bs: 1.69, bn: 2.11, o2: 1.69, u2: 2.17, co0: 1.47, cu0: 2.66, co1: 3.2, fo1: 1.67, "hc+1": 1.45, "hf-1": 2.76 } };
  test("futebol", () => {
    const o = (m: string) => odd1winFut(fut, "Coventry City", "Chelsea", m);
    expect(o("Vitória Chelsea")).toBe(1.7);
    expect(o("Empate")).toBe(4.05);
    expect(o("Chelsea ou empate")).toBe(1.18);
    expect(o("Mais de 2.5 gols")).toBe(1.69);
    expect(o("Ambos marcam: sim")).toBe(1.69);
    expect(o("Coventry City marca")).toBe(1.47);
    expect(o("Coventry City não marca")).toBe(2.66);
    expect(o("Chelsea: Mais de 1.5 gols")).toBe(1.67);
    expect(o("Handicap Coventry City +1.5")).toBe(1.45);
    expect(o("Handicap Chelsea -1.5")).toBe(2.76);
  });
  const nba = { t: [[217.5, 1.85, 1.86]] as [number, number, number][], c: [[113.5, 1.51, 2.4]] as [number, number, number][], f: [[100.5, 1.8, 1.91]] as [number, number, number][],
    h: [[-12.5, 1.63, 2.15]] as [number, number, number][], jp: [["Marcus Smart", "", "ast", 2.5, "o", 1.58, "1win"]] };
  test("NBA (jogo Visitante @ Mandante)", () => {
    const o = (m: string) => odd1winNBA(nba, "Houston Rockets", "Oklahoma City Thunder", m);
    expect(o("Menos de 217.5 pontos")).toBe(1.86);
    expect(o("Houston Rockets: mais de 113.5 pontos")).toBe(1.51);
    expect(o("Oklahoma City Thunder: menos de 100.5 pontos")).toBe(1.91);
    expect(o("Handicap Houston Rockets -12.5")).toBe(1.63);
    expect(o("Handicap Oklahoma City Thunder +12.5")).toBe(2.15);
    expect(o("Marcus Smart · 3+ assistências")).toBe(1.58);
    expect(o("Vitória Houston Rockets")).toBeUndefined();
  });
});
