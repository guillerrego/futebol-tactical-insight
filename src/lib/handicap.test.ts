import { describe, it, expect } from "vitest";
import { handicaps } from "./mercados";
describe("handicap", () => {
  it("+1.5 de um time e -1.5 do outro somam 100%", () => {
    const h = handicaps(2, 0.8, "A", "B");
    const menos = h.find((m) => m.nome === "Handicap A -1.5")!.prob, mais = h.find((m) => m.nome === "Handicap B +1.5")!.prob;
    expect(menos + mais).toBeCloseTo(100, 1);
    expect(h.find((m) => m.nome === "Handicap B +2.5")!.prob).toBeGreaterThan(mais);
  });
});
