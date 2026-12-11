import { describe, it, expect } from "vitest";
import { melhorMaisMenosTime } from "./gols-time";

describe("mais e menos gols de cada time", () => {
  it("mais: a linha mais alta com 70%+; menos: a mais baixa com 70%+", () => {
    const l = [{ linha: 0.5, mais: 92, menos: 8 }, { linha: 1.5, mais: 72, menos: 28 }, { linha: 2.5, mais: 45, menos: 55 }, { linha: 3.5, mais: 22, menos: 78 }, { linha: 4.5, mais: 9, menos: 91 }];
    expect(melhorMaisMenosTime(l)).toEqual({ mais: { linha: 1.5, chance: 72 }, menos: { linha: 3.5, chance: 78 } });
  });
  it("sem linha com 70%, fica a de maior chance", () => {
    const l = [{ linha: 0.5, mais: 60, menos: 40 }, { linha: 1.5, mais: 30, menos: 70 }];
    expect(melhorMaisMenosTime(l).mais).toEqual({ linha: 0.5, chance: 60 });
  });
});
