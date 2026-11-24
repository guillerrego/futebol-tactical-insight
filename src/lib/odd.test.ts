import { describe, expect, it } from "vitest";
import { mostrarOdd, oddDaProb, PROB_MINIMA_ODD, textoOdd } from "./odd";

describe("odd da probabilidade", () => {
  it("converte a porcentagem em odd", () => {
    expect(oddDaProb(90)).toBe("1,11");
    expect(oddDaProb(96)).toBe("1,04");
    expect(oddDaProb(60)).toBe("1,67");
    expect(oddDaProb(0)).toBe("—");
  });

  it("mostra a odd só nas probabilidades de 75% ou mais", () => {
    expect(PROB_MINIMA_ODD).toBe(75);
    expect(mostrarOdd(75)).toBe(true);
    expect(mostrarOdd(74.9)).toBe(false);
    expect(mostrarOdd(85)).toBe(true);
    expect(textoOdd(90)).toBe("odd 1,11");
    expect(textoOdd(78)).toBe("odd 1,28");
    expect(textoOdd(74)).toBe("");
  });
});
