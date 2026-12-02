import { describe, expect, it } from "vitest";
import { chaveSelecao, chavesApostadas } from "./apostas-feitas";

describe("apostas já feitas", () => {
  it("jogador: mesma estatística em outra linha ou com outro separador conta como já apostada", () => {
    expect(chaveSelecao(401, "Jalen Johnson · 15+ pontos")).toBe(chaveSelecao(401, "Jalen Johnson: 18+ pontos"));
    expect(chaveSelecao(401, "Jalen Johnson · 15+ pontos")).not.toBe(chaveSelecao(401, "Jalen Johnson · 8+ rebotes"));
    expect(chaveSelecao(401, "Jalen Johnson · 15+ pontos")).not.toBe(chaveSelecao(402, "Jalen Johnson · 15+ pontos"));
  });
  it("total e pontos do time ignoram a linha e o lado", () => {
    expect(chaveSelecao(401, "Mais de 220.5 pontos")).toBe(chaveSelecao(401, "Total do jogo: menos de 230.5 pontos"));
    expect(chaveSelecao(401, "Atlanta Hawks: mais de 110.5 pontos")).toBe(chaveSelecao(401, "Atlanta Hawks: mais de 108.5 pontos"));
    expect(chaveSelecao(401, "Atlanta Hawks: mais de 110.5 pontos")).not.toBe(chaveSelecao(401, "Mais de 220.5 pontos"));
  });
  it("junta simples e pernas de múltiplas, guardando o mercado apostado", () => {
    const c = chavesApostadas([
      { fixture_id: 401, mercado: "Jalen Johnson · 15+ pontos", pernas: null },
      { fixture_id: 1, mercado: "Múltipla", pernas: [{ fixture_id: 402, mercado: "Mais de 210.5 pontos" }, { fixture_id: 1208397, mercado: "Vitória Flamengo" }] },
    ]);
    expect(c.get(chaveSelecao(401, "Jalen Johnson · 18+ pontos"))).toBe("Jalen Johnson · 15+ pontos");
    expect(c.has(chaveSelecao(402, "Menos de 215.5 pontos"))).toBe(true);
    expect(c.has(chaveSelecao(1208397, "Vitória Flamengo"))).toBe(true);
    expect(c.has(chaveSelecao(1208397, "Mais de 1.5 gols"))).toBe(false);
  });
});
