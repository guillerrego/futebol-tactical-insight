import { describe, expect, it } from "vitest";
import { PROB_MINIMA_DESTAQUE, destacarProb } from "./destaque";

describe("destaque das porcentagens", () => {
  it("destaca só as porcentagens acima de 74%", () => {
    expect(PROB_MINIMA_DESTAQUE).toBe(75);
    expect(destacarProb(75)).toBe(true);
    expect(destacarProb(99)).toBe(true);
    expect(destacarProb(74.9)).toBe(false);
    expect(destacarProb(74)).toBe(false);
    expect(destacarProb(0)).toBe(false);
  });

  it("não destaca valores inválidos", () => {
    expect(destacarProb(Number.NaN)).toBe(false);
    expect(destacarProb(Number.POSITIVE_INFINITY)).toBe(false);
  });
});
