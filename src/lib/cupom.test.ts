import { describe, expect, it } from "vitest";
import { idSelecao, juntarSelecoes, MAX_SELECOES } from "./cupom";

const s = (fixture_id: number, mercado: string) => ({ fixture_id, jogo: "A @ B", mercado, probabilidade: 80 });

describe("cupom", () => {
  it("junta seleções sem repetir o mesmo jogo e mercado", () => {
    const r = juntarSelecoes([s(1, "X 15+ pontos")], [s(1, "X 15+ pontos"), s(1, "Y 5+ rebotes"), s(2, "X 15+ pontos")]);
    expect(r.map(idSelecao)).toEqual(["1|X 15+ pontos", "1|Y 5+ rebotes", "2|X 15+ pontos"]);
  });
  it("limita a 20 seleções", () => {
    expect(juntarSelecoes([], Array.from({ length: 30 }, (_, i) => s(i + 1, "m")))).toHaveLength(MAX_SELECOES);
  });
});
