import { describe, expect, test } from "bun:test";
import { chanceRealTop8, filtrarCandidatosTop8, umPorJogo } from "./top8-regras";

describe("regras do Top 8 (futebol)", () => {
  const porTipo = new Map([["Menos de gols", { tipo: "Menos de gols", acerto: 80, chanceMedia: 90, resolvidos: 40 }],
    ["Poucos", { tipo: "Poucos", acerto: 50, chanceMedia: 90, resolvidos: 5 }], ["Bom", { tipo: "Bom", acerto: 95, chanceMedia: 90, resolvidos: 30 }]]);
  test("chance real só baixa, e só com 15+ conferidos", () => {
    expect(chanceRealTop8(90, porTipo.get("Menos de gols"))).toBe(80);
    expect(chanceRealTop8(90, porTipo.get("Poucos"))).toBe(90);
    expect(chanceRealTop8(90, porTipo.get("Bom"))).toBe(90);
  });
  test("odd mínima 1,15, sem odd fica de fora e precisa ter valor", () => {
    const r = filtrarCandidatosTop8([
      { chance: 95, odd: 1.08, tipo: "Bom" },
      { chance: 90, tipo: "Bom" },
      { chance: 90, odd: 1.2, tipo: "Menos de gols" }, // real 80 × 1,2 = 0,96: sem valor
      { chance: 90, odd: 1.2, tipo: "Bom" },
      { chance: 90, odd: 1.3, oddEstimada: true, tipo: "Bom" },
    ], porTipo);
    expect(r).toHaveLength(1);
    expect(r[0]!.ev).toBe(8);
  });
  test("um palpite por jogo", () => {
    expect(umPorJogo([{ fixture: 1, m: "a" }, { fixture: 1, m: "b" }, { fixture: 2, m: "c" }]).map((x) => x.m)).toEqual(["a", "c"]);
  });
});
