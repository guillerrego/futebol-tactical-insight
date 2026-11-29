import { describe, it, expect } from "vitest";
import { aproveitamento, chanceCasa, mercadosNBA, type JogoNBA } from "./nba";
const t = (c: string, m = 110) => ({ nome: "X", campanha: c, campanhaLocal: c, mediaPontos: m });
describe("nba", () => {
  it("aproveitamento suavizado", () => { expect(aproveitamento("8-0")).toBeCloseTo(0.9); expect(aproveitamento("")).toBeNull(); });
  it("times iguais dão 50%", () => { expect(chanceCasa({ id: "1", hora: "", status: "", encerrado: false, casa: t("5-5"), fora: t("5-5") })).toBeCloseTo(0.5); });
  it("total de pontos: linhas mais baixas têm chance maior", () => {
    const m = mercadosNBA({ id: "1", hora: "", status: "", encerrado: false, casa: t("5-5"), fora: t("5-5") });
    const maisBaixa = m[2], maisAlta = m[3];
    expect(maisBaixa).toBeDefined(); expect(maisAlta).toBeDefined();
    if (!maisBaixa || !maisAlta) throw new Error("Linhas ausentes");
    expect(maisBaixa.prob).toBeGreaterThan(maisAlta.prob);
    expect(maisBaixa.prob).toBeGreaterThanOrEqual(80);
  });
});
