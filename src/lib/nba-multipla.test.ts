import { describe, expect, it } from "vitest";
import { conferirMultiplaNBA, montarMultiplaNBA, oddEstimadaNBA, oddJustaNBA } from "./nba-multipla";
import type { BoxscoreCompactoNBA, MercadoJogadorNBA } from "./nba-jogadores";

const agora = Date.parse("2026-12-01T20:00:00Z");
const merc = (jogadorId: string, prob: number, extra: Partial<MercadoJogadorNBA> = {}): MercadoJogadorNBA => ({
  jogadorId, jogador: `J${jogadorId}`, time: "T", estat: "pts", linha: 15, nome: "15+ pontos", prob,
  temporada: { acertos: 1, jogos: 1 }, ultimos: { acertos: 1, jogos: 1 }, media: 20, duvida: false, ajustes: [],
  setenta: { linha: 14, prob, temporada: { acertos: 1, jogos: 1 }, ultimos: { acertos: 1, jogos: 1 }, minutos: 30, mediaAjustada: 20, faixa: [26, 35], amostraPequena: false },
  ...extra,
});
const jogo = (id: string, h: number) => ({ id, hora: new Date(agora + h * 3600_000).toISOString(), casa: `C${id}`, fora: `F${id}` });

describe("múltipla do dia", () => {
  it("odd justa e odd estimada com a margem da casa", () => {
    expect(oddJustaNBA(80)).toBe(1.25);
    expect(oddEstimadaNBA(80)).toBe(1.16);
    expect(oddEstimadaNBA(99)).toBe(1.01);
  });
  it("odd total entre 1,45 e 1,85, uma perna por jogo, sem jogador em dúvida, maior chance", () => {
    const m = montarMultiplaNBA([
      { jogo: jogo("1", 2), mercados: [merc("a", 95, { duvida: true }), merc("b", 84), merc("c", 82)] },
      { jogo: jogo("2", 1), mercados: [merc("d", 83)] },
      { jogo: jogo("3", 3), mercados: [merc("e", 82)] },
      { jogo: jogo("4", 4), mercados: [merc("f", 81)] },
    ], "2026-12-01", agora);
    expect(m.oddEstimada).toBeGreaterThanOrEqual(1.45);
    expect(m.oddEstimada).toBeLessThanOrEqual(1.85);
    expect(m.pernas.some((p) => p.jogadorId === "a")).toBe(false);
    expect(new Set(m.pernas.map((p) => p.eventoId)).size).toBe(m.pernas.length);
    expect(m.pernas.map((p) => p.hora)).toEqual([...m.pernas.map((p) => p.hora)].sort());
    expect(m.oddEstimada).toBeCloseTo(m.pernas.reduce((o, p) => o * p.oddEstimada, 1), 2);
  });
  it("com pernas de chance muito alta, junta mais pernas até chegar na faixa", () => {
    const m = montarMultiplaNBA(["1", "2", "3", "4", "5", "6", "7"].map((id) => ({ jogo: jogo(id, 1), mercados: [merc(id, 87)] })), "d", agora);
    expect(m.pernas.length).toBeGreaterThanOrEqual(4);
    expect(m.oddEstimada).toBeGreaterThanOrEqual(1.45);
  });
  it("nunca põe 2 jogadores do mesmo jogo, mesmo sem chegar na faixa", () => {
    const m = montarMultiplaNBA([{ jogo: jogo("1", 2), mercados: [merc("a", 84), merc("b", 83), merc("c", 82)] }], "2026-12-01", agora);
    expect(m.pernas).toEqual([]);
  });
  it("sem combinação na faixa, fica sem pernas", () => {
    expect(montarMultiplaNBA([{ jogo: jogo("1", 1), mercados: [merc("a", 95)] }], "d", agora).pernas).toHaveLength(0);
  });
  it("ignora jogos que já começaram", () => {
    const m = montarMultiplaNBA([{ jogo: jogo("1", -1), mercados: [merc("a", 80)] }, { jogo: jogo("2", 1), mercados: [merc("b", 80)] }, { jogo: jogo("3", 1), mercados: [merc("c", 80)] }, { jogo: jogo("4", 1), mercados: [merc("d", 80)] }], "d", agora);
    expect(m.pernas.map((p) => p.jogadorId)).not.toContain("a");
  });
});

describe("conferência da múltipla", () => {
  const m = montarMultiplaNBA(["1", "2", "3"].map((id) => ({ jogo: jogo(id, 1), mercados: [merc(id, 80)] })), "2026-12-01", agora);
  const box = (id: string, jogadorId: string | null, pts: number): BoxscoreCompactoNBA => ({ id, hora: "", times: { t: jogadorId ? [{ id: jogadorId, nome: "x", linha: { jogo: id, hora: "", min: 30, pts, reb: 0, ast: 0, tres: 0 } }] : [] } });
  it("bate quando todas as pernas batem", () => {
    const r = conferirMultiplaNBA(m, new Map([["1", box("1", "1", 20)], ["2", box("2", "2", 15)], ["3", box("3", "3", 30)]]));
    expect(r.ok).toBe(true);
    expect(r.pernas.map((p) => p.valor)).toEqual([20, 15, 30]);
  });
  it("uma perna errada derruba a múltipla, mesmo com jogos pendentes", () => {
    expect(conferirMultiplaNBA(m, new Map([["1", box("1", "1", 10)]])).ok).toBe(false);
  });
  it("aguarda enquanto falta jogo; jogador que não jogou anula só a perna", () => {
    expect(conferirMultiplaNBA(m, new Map([["1", box("1", "1", 20)]])).ok).toBeUndefined();
    const r = conferirMultiplaNBA(m, new Map([["1", box("1", null, 0)], ["2", box("2", "2", 15)], ["3", box("3", "3", 30)]]));
    expect(r.pernas[0]?.devolucao).toBe(true);
    expect(r.ok).toBe(true);
  });
});
