import { describe, it, expect } from "vitest";
import { linhaDesempenho, ordenarDesempenho, semHistorico } from "./desempenho";

const it_ = (ok: boolean | null, odd = 1.8, prob = 60) => ({ ok, odd, prob });
describe("painel de desempenho", () => {
  it("acerto, lucro, ROI e veredito", () => {
    const l = linhaDesempenho("A", "futebol", [...Array.from({ length: 20 }, () => it_(true)), ...Array.from({ length: 15 }, () => it_(false)), it_(null)]);
    expect(l).toMatchObject({ resolvidos: 35, acertos: 20, acerto: 57.1, chanceMedia: 60, lucro: 1, roi: 2.9, veredito: "lucro" });
    expect(linhaDesempenho("B", "nba", [it_(true), it_(false)]).veredito).toBe("pouca-amostra");
    expect(linhaDesempenho("C", "nba", Array.from({ length: 40 }, (_, i) => it_(i % 3 === 0))).veredito).toBe("prejuizo");
    expect(linhaDesempenho("D", "futebol", Array.from({ length: 40 }, () => ({ ok: true, prob: 80 }))).veredito).toBe("sem-odd");
  });
  it("ordem: lucro, pouca amostra, prejuízo, sem histórico", () => {
    const lucro = linhaDesempenho("L", "futebol", Array.from({ length: 40 }, () => it_(true)));
    const perde = linhaDesempenho("P", "futebol", Array.from({ length: 40 }, () => it_(false)));
    const pouca = linhaDesempenho("X", "futebol", [it_(true)]);
    expect(ordenarDesempenho([semHistorico("S", "futebol", ""), perde, pouca, lucro]).map((l) => l.secao)).toEqual(["L", "X", "P", "S"]);
  });
});

import { linhaDesempenho as ld2 } from "./desempenho";
describe("visão desde a versão nova", () => {
  it("separa os palpites a partir de 16/12/2026", () => {
    const l = ld2("X", "futebol", [{ prob: 70, ok: true, odd: 1.5, data: "2026-12-10" }, { prob: 70, ok: false, odd: 1.5, data: "2026-12-16" }, { prob: 70, ok: true, odd: 1.5, data: "2026-12-17" }]);
    expect(l.resolvidos).toBe(3); expect(l.nova!.resolvidos).toBe(2); expect(l.nova!.acertos).toBe(1);
  });
});
