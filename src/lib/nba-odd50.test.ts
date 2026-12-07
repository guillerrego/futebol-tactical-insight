import { describe, expect, it } from "vitest";
import { montarOdd50, pernasUltimoJogoNBA, type PernaOdd50 } from "./nba-odd50";
import type { JogadorTemporadaNBA, LinhaJogadorNBA } from "./nba-jogadores";

const l = (i: number, pts: number, min = 34): LinhaJogadorNBA => ({ jogo: `g${i}`, hora: new Date(Date.UTC(2026, 10, 30 - i)).toISOString(), min, pts, reb: 6, ast: 5, tres: 2 });
const jogo = { id: "401", hora: "2030-01-01T00:00:00Z", casa: "Celtics", fora: "Hawks" };

describe("múltipla odd 50", () => {
  it("linha = último jogo, só principais jogadores e chance 35–65%", () => {
    // último jogo 28 pts; temporada alterna 20 e 30 → chance de 28+ perto de 50%
    const jogos = [l(0, 28), ...Array.from({ length: 15 }, (_, i) => l(i + 1, i % 2 ? 30 : 20))];
    const j: JogadorTemporadaNBA = { id: "a", nome: "Tatum", timeId: "1", time: "Celtics", jogos };
    const reserva: JogadorTemporadaNBA = { id: "b", nome: "Reserva", timeId: "1", time: "Celtics", jogos: jogos.map((x) => ({ ...x, min: 15 })) };
    const r = pernasUltimoJogoNBA(jogo, [j, reserva], {}, new Map([["a", false], ["b", false]]));
    const pts = r.find((p) => p.estat === "pts")!;
    expect(pts.linha).toBe(28);
    expect(pts.nome).toBe("28+ pontos");
    expect(pts.prob).toBeGreaterThanOrEqual(35);
    expect(pts.prob).toBeLessThanOrEqual(65);
    expect(r.every((p) => p.jogadorId === "a")).toBe(true);
    expect(pernasUltimoJogoNBA(jogo, [j], {}, new Map([["a", true]]))).toEqual([]); // em dúvida
  });
  it("junta pernas até odd 40–65, um mercado por jogador, até 2 por jogo", () => {
    const c = (i: number, prob: number): PernaOdd50 => ({ eventoId: `e${Math.floor(i / 3)}`, hora: "2030-01-01T00:00:00Z", jogo: "x", jogadorId: `p${i}`, jogador: `P${i}`, time: "T", estat: "pts", linha: 20, nome: "20+ pontos", prob, oddJusta: 100 / prob, oddEstimada: Math.round(100 / prob * 0.93 * 100) / 100, ultimo: 20 });
    const cands = Array.from({ length: 18 }, (_, i) => c(i, 50 + (i % 5)));
    const m = montarOdd50(cands, "2030-01-01", Date.parse("2029-12-31T00:00:00Z"))!;
    expect(m.oddEstimada).toBeGreaterThanOrEqual(40);
    expect(m.oddEstimada).toBeLessThanOrEqual(65);
    expect(new Set(m.pernas.map((p) => p.jogadorId)).size).toBe(m.pernas.length);
    for (const e of new Set(m.pernas.map((p) => p.eventoId))) expect(m.pernas.filter((p) => p.eventoId === e).length).toBeLessThanOrEqual(2);
    expect(montarOdd50([c(0, 50)], "2030-01-01", 0)).toBeNull();
  });
});

import { formaLinhaNBA } from "./nba-odd50";
describe("linha da odd 50 pelos últimos 5 e 10 jogos", () => {
  it("avalia a linha", () => {
    expect(formaLinhaNBA([25, 22, 26, 24, 20, 23, 25, 21, 27, 24], 22)).toMatchObject({ media5: 23.4, media10: 23.7, bateu5: 4, bateu10: 8, avaliacao: "boa" });
    expect(formaLinhaNBA([30, 18, 17, 19, 16, 18, 20, 17, 18, 19], 25).avaliacao).toBe("arriscada");
    expect(formaLinhaNBA([25, 20, 26, 21, 24, 22, 25, 19, 26, 20], 24).avaliacao).toBe("apertada");
  });
});

import { resumoOdd50 } from "./nba-odd50";
describe("estatísticas da odd 50", () => {
  it("conta múltiplas, lucro com a odd estimada e acerto por selo", () => {
    const f = (avaliacao: "boa" | "apertada" | "arriscada") => ({ media5: 0, media10: 0, bateu5: 0, jogos5: 5, bateu10: 0, jogos10: 10, avaliacao });
    const r = resumoOdd50([
      { chance: 2, oddEstimada: 50, ok: true, pernas: [{ prob: 50, oddEstimada: 5, ok: true, forma: f("boa") }, { prob: 50, oddEstimada: 2, devolucao: true }, { prob: 50, oddEstimada: 5, ok: true, forma: f("arriscada") }] },
      { chance: 2, oddEstimada: 48, ok: false, pernas: [{ prob: 50, oddEstimada: 2, ok: false, forma: f("arriscada") }, { prob: 50, oddEstimada: 2, ok: true, forma: f("boa") }] },
      { chance: 2, oddEstimada: 45, pernas: [{ prob: 50, oddEstimada: 2 }] },
    ]);
    expect(r).toMatchObject({ multiplas: 2, bateram: 1, taxa: 50, lucro: 23, roi: 1150, pendentes: 1, pernas: 4, pernasAcertos: 3 });
    expect(r.porSelo.find((x) => x.avaliacao === "boa")).toMatchObject({ pernas: 2, acertos: 2 });
    expect(r.porSelo.find((x) => x.avaliacao === "arriscada")).toMatchObject({ pernas: 2, acertos: 1 });
  });
});
