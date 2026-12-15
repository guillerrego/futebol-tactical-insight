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
