import { describe, expect, it } from "vitest";
import { chavesApostadas } from "./apostas-feitas";

describe("apostas já feitas", () => {
  it("junta seleções de simples e de pernas de múltiplas", () => {
    const c = chavesApostadas([
      { fixture_id: 401000001, mercado: "Jalen Johnson · 15+ pontos", pernas: null },
      { fixture_id: 1, mercado: "Múltipla", pernas: [{ fixture_id: 401000002, mercado: "Mais de 210.5 pontos" }, { fixture_id: 1208397, mercado: "Vitória Flamengo" }] },
    ]);
    expect(c.has("401000001|Jalen Johnson · 15+ pontos")).toBe(true);
    expect(c.has("401000002|Mais de 210.5 pontos")).toBe(true);
    expect(c.has("1208397|Vitória Flamengo")).toBe(true);
    expect(c.has("1|Múltipla")).toBe(false);
  });
});
