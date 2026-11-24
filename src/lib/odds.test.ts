import { describe, expect, it } from "vitest";
import { melhoresOdds } from "./odds";

describe("melhoresOdds", () => {
  it("escolhe a maior odd de cada resultado entre as casas", () => {
    const r = melhoresOdds({ bookmakers: [
      { name: "Bet365", bets: [{ id: 1, values: [{ value: "Home", odd: "1.36" }, { value: "Draw", odd: "5.00" }, { value: "Away", odd: "6.00" }] }] },
      { name: "Betano", bets: [{ id: 1, values: [{ value: "Home", odd: "1.40" }, { value: "Draw", odd: "4.80" }, { value: "Away", odd: "6.50" }] }] },
    ] });
    expect(r.casa).toEqual({ odd: 1.4, casa: "Betano" });
    expect(r.empate).toEqual({ odd: 5, casa: "Bet365" });
    expect(r.fora).toEqual({ odd: 6.5, casa: "Betano" });
  });
});
