import { describe, expect, it } from "vitest";
import { acertou, resumoAcertos } from "./acertos";

describe("acertos", () => {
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
