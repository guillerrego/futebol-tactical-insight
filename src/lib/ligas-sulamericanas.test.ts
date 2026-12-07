import { describe, it, expect } from "vitest";
import { ligaCoberta, primeiraSulAmericana } from "./ligas-sulamericanas";

describe("primeira divisão de Bolívia, Chile, Equador, Paraguai e Uruguai", () => {
  it("reconhece as ligas pelo país e pelo nome", () => {
    expect(primeiraSulAmericana({ id: 344, name: "Primera División", country: "Bolivia" })).toBe(true);
    expect(primeiraSulAmericana({ id: 265, name: "Primera División", country: "Chile" })).toBe(true);
    expect(primeiraSulAmericana({ id: 242, name: "Liga Pro", country: "Ecuador" })).toBe(true);
    expect(primeiraSulAmericana({ id: 250, name: "Division Profesional - Apertura", country: "Paraguay" })).toBe(true);
    expect(primeiraSulAmericana({ id: 252, name: "Division Profesional - Clausura", country: "Paraguay" })).toBe(true);
    expect(primeiraSulAmericana({ id: 268, name: "Primera División - Apertura", country: "Uruguay" })).toBe(true);
    expect(primeiraSulAmericana({ id: 269, name: "Primera División - Intermedio", country: "Uruguay" })).toBe(true);
  });
  it("deixa de fora segunda divisão, feminino, copas e outros países", () => {
    expect(primeiraSulAmericana({ id: 1, name: "Primera B", country: "Chile" })).toBe(false);
    expect(primeiraSulAmericana({ id: 1, name: "Serie B", country: "Ecuador" })).toBe(false);
    expect(primeiraSulAmericana({ id: 1, name: "Division Intermedia", country: "Paraguay" })).toBe(false);
    expect(primeiraSulAmericana({ id: 1, name: "Segunda División", country: "Uruguay" })).toBe(false);
    expect(primeiraSulAmericana({ id: 1, name: "Primera División Women", country: "Chile" })).toBe(false);
    expect(primeiraSulAmericana({ id: 1, name: "Copa Chile", country: "Chile" })).toBe(false);
    expect(primeiraSulAmericana({ id: 1, name: "Super Cup", country: "Uruguay" })).toBe(false);
    expect(primeiraSulAmericana({ id: 1, name: "Primera División", country: "Peru" })).toBe(false);
  });
  it("mantém a lista fixa de ids", () => {
    expect(ligaCoberta([71], { id: 71, name: "Serie A", country: "Brazil" })).toBe(true);
    expect(ligaCoberta([71], { id: 999, name: "Serie A", country: "Italy" })).toBe(false);
  });
});
