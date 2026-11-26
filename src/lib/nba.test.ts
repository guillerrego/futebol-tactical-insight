import { describe, it, expect } from "vitest";
import { aproveitamento, chanceCasa, mercadosNBA, type JogoNBA } from "./nba";
const t = (c: string, m = 110) => ({ nome: "X", campanha: c, campanhaLocal: c, mediaPontos: m });
describe("nba", () => {
  it("aproveitamento suavizado", () => { expect(aproveitamento("8-0")).toBeCloseTo(0.9); expect(aproveitamento("")).toBeNull(); });
  it("times iguais dão 50%", () => { expect(chanceCasa({ id: "1", hora: "", status: "", encerrado: false, casa: t("5-5"), fora: t("5-5") })).toBeCloseTo(0.5); });
  it("total de pontos: linhas mais baixas têm chance maior", () => {
    const m = mercadosNBA({ id: "1", hora: "", status: "", encerrado: false, casa: t("5-5"), fora: t("5-5") });
    expect(m[2]!.prob).toBeGreaterThan(m[3]!.prob);
    expect(m[2]!.prob).toBeGreaterThanOrEqual(80);
  });
});
