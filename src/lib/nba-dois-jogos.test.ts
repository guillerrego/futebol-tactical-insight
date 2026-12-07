import { describe, it, expect } from "vitest";
import { destaquesDoisJogosNBA } from "./nba-dois-jogos";
import type { JogadorTemporadaNBA } from "./nba-jogadores";

const linha = (pts: number, reb: number, ast: number, min = 34) => ({ jogo: "x", hora: "2026-12-01T00:00:00Z", min, pts, reb, ast, tres: 1 });
const jogo = { id: "1", hora: "2026-12-07T00:00:00Z", casa: "Lakers", fora: "Celtics" };

describe("destaque nos 2 últimos jogos (NBA)", () => {
  it("escolhe o mercado em que o jogador passou do normal nos 2 últimos jogos", () => {
    // Rebotes: média ~7, mas fez 12 e 13 nos 2 últimos; pontos no normal.
    const j: JogadorTemporadaNBA = { id: "a", nome: "Fulano", timeId: "t", time: "LAL",
      jogos: [linha(20, 12, 3), linha(21, 13, 3), ...Array.from({ length: 12 }, (_, i) => linha(20 + (i % 3), 6 + (i % 3) * 2, 3))] };
    const r = destaquesDoisJogosNBA(jogo, [j], {}, new Map([["a", false]]));
    expect(r).toHaveLength(1);
    expect(r[0]!.ultimos).toEqual([12, 13]);
    expect(r[0]!.estat).toBe("reb");
    expect(r[0]!.destaque).toBeGreaterThan(1.3);
  });
  it("ignora quem está em dúvida ou jogou pouco num dos 2 últimos", () => {
    const j: JogadorTemporadaNBA = { id: "b", nome: "B", timeId: "t", time: "LAL", jogos: [linha(30, 10, 5, 10), ...Array.from({ length: 8 }, () => linha(25, 8, 5))] };
    expect(destaquesDoisJogosNBA(jogo, [j], {}, new Map([["b", false]]))).toEqual([]);
    expect(destaquesDoisJogosNBA(jogo, [{ ...j, jogos: Array.from({ length: 8 }, () => linha(25, 8, 5)) }], {}, new Map([["b", true]]))).toEqual([]);
  });
});

describe("destaque nos últimos N jogos", () => {
  it("com 5 jogos, a linha precisa ter batido em 4 dos 5", () => {
    const j: JogadorTemporadaNBA = { id: "c", nome: "C", timeId: "t", time: "LAL",
      jogos: [linha(20, 11, 3), linha(20, 12, 3), linha(20, 4, 3), linha(20, 10, 3), linha(20, 11, 3), ...Array.from({ length: 12 }, (_, i) => linha(20, 6 + (i % 4), 3))] };
    const r = destaquesDoisJogosNBA(jogo, [j], {}, new Map([["c", false]]), 5);
    expect(r).toHaveLength(1);
    // Rebotes em alta: o mercado escolhido é de rebotes (sozinho ou rebotes + assistências).
    expect(["reb", "ra"]).toContain(r[0]!.estat);
    expect(r[0]!.ultimos).toHaveLength(5);
    expect(r[0]!.bateu).toBeGreaterThanOrEqual(4);
  });
});

describe("só o último jogo", () => {
  it("usa o último jogo e traz as médias da temporada", () => {
    const j: JogadorTemporadaNBA = { id: "d", nome: "D", timeId: "t", time: "LAL",
      jogos: [linha(31, 7, 4), ...Array.from({ length: 10 }, (_, i) => linha(22 + (i % 5) * 2, 7, 4))] };
    const r = destaquesDoisJogosNBA(jogo, [j], {}, new Map([["d", false]]), 1);
    expect(r).toHaveLength(1);
    expect(r[0]!.ultimos).toHaveLength(1);
    expect(r[0]!.temporada).toMatchObject({ jogos: 11, reb: 7, ast: 4, min: 34 });
  });
});

import { resumoFormaNBA } from "./nba-dois-jogos";
describe("estatísticas da forma no último jogo", () => {
  it("acerto, lucro pela odd estimada e faixas de destaque", () => {
    const r = resumoFormaNBA([
      { prob: 60, oddEstimada: 1.6, destaque: 1.2, ok: true },
      { prob: 60, oddEstimada: 1.6, destaque: 1.5, ok: false },
      { prob: 70, oddEstimada: 1.4, destaque: 1.8, ok: true },
      { prob: 70, oddEstimada: 1.4, destaque: 1.8, devolucao: true },
      { prob: 70, oddEstimada: 1.4, destaque: 1.2 },
    ]);
    expect(r).toMatchObject({ palpites: 3, acertos: 2, lucro: 0, pendentes: 1, devolucoes: 1 });
    expect(r.porFaixa.map((f) => f.palpites)).toEqual([1, 1, 1]);
  });
});
