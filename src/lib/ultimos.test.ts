import { describe, expect, it } from "vitest";
import { resumoUltimos, type Resultado } from "./ultimos";

const r = (dia: number, casa_id: number, fora_id: number, gc: number, gf: number): Resultado =>
  ({ data: `2026-11-${String(dia).padStart(2, "0")}`, casa_id, casa: `T${casa_id}`, fora_id, fora: `T${fora_id}`, gols_casa: gc, gols_fora: gf });

describe("resumoUltimos", () => {
  it("usa só os 7 jogos mais recentes do time", () => {
    const rows = Array.from({ length: 10 }, (_, i) => r(i + 1, 1, 2, 1, 0));
    const u = resumoUltimos(rows, 1);
    expect(u.jogos.length).toBe(7);
    expect(u.jogos[0]?.data).toBe("2026-11-10");
  });
  it("conta vitória como visitante pelo ponto de vista do time", () => {
    const u = resumoUltimos([r(1, 2, 1, 0, 2)], 1);
    expect(u.v).toBe(1);
    expect(u.golsPro).toBe(2);
  });
});
