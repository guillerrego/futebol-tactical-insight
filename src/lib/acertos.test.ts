import { describe, expect, it } from "vitest";
import { acertou, INICIO_ESTATISTICAS_PALPITES, palpitesDoPeriodo, resumoAcertos } from "./acertos";

describe("acertos", () => {
  it("zera os palpites anteriores e começa nos jogos de 26/11/2026", () => {
    expect(INICIO_ESTATISTICAS_PALPITES).toBe("2026-11-26");
    const jogo = { casa: "A", fora: "B", gc: 1, gf: 0, palpites: [{ nome: "A marca", prob: 90 }], previsto: { min: 0, max: 2 } };
    const antigo = { ...jogo, data: "2026-11-25" };
    expect(resumoAcertos(palpitesDoPeriodo([antigo]))).toMatchObject({ total: 0, acertos: 0, taxa: 0, faixa: { total: 0 }, mercados: [], detalhes: [] });
    const novos = palpitesDoPeriodo([antigo, { ...jogo, data: "2026-11-26" }, { ...jogo, data: "2026-11-27" }]);
    expect(novos.map((j) => j.data)).toEqual(["2026-11-26", "2026-11-27"]);
    expect(resumoAcertos(novos)).toMatchObject({ total: 2, acertos: 2, taxa: 100 });
  });
  it("confere linhas de gols", () => {
    expect(acertou("Mais de 2.5 gols", "A", "B", 2, 1)).toBe(true);
    expect(acertou("Menos de 2.5 gols", "A", "B", 2, 1)).toBe(false);
  });
  it("confere gols por time", () => {
    expect(acertou("A marca", "A", "B", 1, 0)).toBe(true);
    expect(acertou("B marca", "A", "B", 1, 0)).toBe(false);
    expect(acertou("B não marca", "A", "B", 1, 0)).toBe(true);
    expect(acertou("A marca 2+", "A", "B", 1, 0)).toBe(false);
  });
  it("calcula taxa de acerto", () => {
    const r = resumoAcertos([{ casa: "A", fora: "B", gc: 2, gf: 0, palpites: [{ nome: "A marca", prob: 90 }, { nome: "B marca", prob: 86 }], previsto: { min: 1, max: 3 } }]);
    expect(r.total).toBe(2); expect(r.acertos).toBe(1); expect(r.taxa).toBe(50); expect(r.faixa.taxa).toBe(100);
  });
});
describe("acertos EV+", () => {
  it("confere 1X2, chance dupla, handicap e ambos marcam", () => {
    expect(acertou("Vitória A", "A", "B", 2, 1)).toBe(true);
    expect(acertou("Empate", "A", "B", 2, 1)).toBe(false);
    expect(acertou("B ou empate", "A", "B", 1, 1)).toBe(true);
    expect(acertou("Handicap A -1.5", "A", "B", 2, 1)).toBe(false);
    expect(acertou("Handicap B +1.5", "A", "B", 2, 1)).toBe(true);
    expect(acertou("Ambos marcam: sim", "A", "B", 2, 1)).toBe(true);
  });
});
