import { describe, it, expect } from "vitest";
import { compararOdds } from "./comparar-odds";
describe("comparação com a casa", () => {
  it("compara 75% (odd 1,333…) com a cotação 1,55 da casa", () => {
    const resultado = compararOdds(75, "1,55");
    expect(resultado?.oddEstatistica).toBeCloseTo(100 / 75);
    expect(resultado?.oddCasa).toBe(1.55);
    expect(resultado?.comparacao).toBe("acima");
  });
  it("distingue abaixo e igual sem usar a odd arredondada", () => {
    expect(compararOdds(80, "1.25")?.comparacao).toBe("igual");
    expect(compararOdds(75, "1,33")?.comparacao).toBe("abaixo");
  });
  it("não compara odds inválidas nem probabilidades abaixo de 75%", () => {
    for (const texto of ["", "abc", "1", "-2", "Infinity"]) expect(compararOdds(75, texto)).toBeNull();
    expect(compararOdds(74, "1,55")).toBeNull();
  });
});