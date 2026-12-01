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
  it("uma perna por jogo, a de maior chance, sem jogador em dúvida", () => {
    const m = montarMultiplaNBA([
      { jogo: jogo("1", 2), mercados: [merc("a", 95, { duvida: true }), merc("b", 90), merc("c", 85)] },
      { jogo: jogo("2", 1), mercados: [merc("d", 88)] },
      { jogo: jogo("3", 3), mercados: [merc("e", 86)] },
    ], "2026-12-01", agora);
    expect(m.pernas.map((p) => p.jogadorId)).toEqual(["d", "b", "e"]); // ordem de horário
    expect(new Set(m.pernas.map((p) => p.eventoId)).size).toBe(3);
    expect(m.chance).toBeCloseTo(88 * 90 * 86 / 10000, 1);
    expect(m.oddEstimada).toBeCloseTo(m.pernas.reduce((o, p) => o * p.oddEstimada, 1), 2);
  });
  it("4 pernas se a chance total ficar em 45% ou mais; senão 3", () => {
    const quatro = montarMultiplaNBA(["1", "2", "3", "4", "5"].map((id) => ({ jogo: jogo(id, 1), mercados: [merc(id, 88)] })), "d", agora);
    expect(quatro.pernas).toHaveLength(4);
    const tres = montarMultiplaNBA(["1", "2", "3", "4"].map((id) => ({ jogo: jogo(id, 1), mercados: [merc(id, 81)] })), "d", agora);
    expect(tres.pernas).toHaveLength(3);
  });
  it("ignora jogos que já começaram", () => {
    const m = montarMultiplaNBA([{ jogo: jogo("1", -1), mercados: [merc("a", 95)] }, { jogo: jogo("2", 1), mercados: [merc("b", 85)] }], "d", agora);
    expect(m.pernas.map((p) => p.jogadorId)).toEqual(["b"]);
  });
});

describe("conferência da múltipla", () => {
  const m = montarMultiplaNBA(["1", "2", "3"].map((id) => ({ jogo: jogo(id, 1), mercados: [merc(id, 88)] })), "2026-12-01", agora);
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
