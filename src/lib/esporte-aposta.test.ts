import { describe, expect, it } from "vitest";
import { apostaNoEsporte, esporteDaAposta, esporteDoJogo } from "./esporte-aposta";

describe("esporte da aposta", () => {
  it("reconhece o esporte pelo id do jogo", () => {
    expect(esporteDoJogo(1208397)).toBe("futebol"); // API-Football
    expect(esporteDoJogo(401810125)).toBe("nba"); // ESPN
    expect(esporteDoJogo(1)).toBe("futebol");
    expect(esporteDoJogo(2)).toBe("nba");
  });
  it("múltiplas: um esporte só ou mista", () => {
    expect(esporteDaAposta({ fixture_id: 401810125, pernas: [{ fixture_id: 401810125 }, { fixture_id: 401810126 }] })).toBe("nba");
    expect(esporteDaAposta({ fixture_id: 1208397, pernas: [{ fixture_id: 1208397 }, { fixture_id: 401810125 }] })).toBe("mista");
    expect(esporteDaAposta({ fixture_id: 1208397, pernas: null })).toBe("futebol");
  });
  it("mistas aparecem nas duas abas", () => {
    const mista = { fixture_id: 1, pernas: [{ fixture_id: 1 }, { fixture_id: 2 }] };
    expect(apostaNoEsporte(mista, "futebol")).toBe(true);
    expect(apostaNoEsporte(mista, "nba")).toBe(true);
    expect(apostaNoEsporte({ fixture_id: 2 }, "futebol")).toBe(false);
    expect(apostaNoEsporte({ fixture_id: 2 }, "todas")).toBe(true);
  });
});
