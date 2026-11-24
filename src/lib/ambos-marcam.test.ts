import { describe, expect, it } from "vitest";
import { incluirAmbosMarcam } from "./ambos-marcam";

describe("ambos marcam na lista de registro", () => {
  const jogo = { fixture_id: 1, jogo: "Real Madrid × PSV Eindhoven" };
  it("inclui sim 44% e não 56% no Real Madrid mesmo abaixo de 75%", () => {
    expect(incluirAmbosMarcam([], jogo, 1.75, 0.75)).toEqual([
      { ...jogo, mercado: "Ambos marcam: sim", probabilidade: 44 },
      { ...jogo, mercado: "Ambos marcam: não", probabilidade: 56 },
    ]);
  });
  it("inclui as duas opções também nos demais jogos", () => {
    const outro = { fixture_id: 2, jogo: "Time A × Time B" };
    expect(incluirAmbosMarcam([], outro, 2, 2)).toEqual([
      { ...outro, mercado: "Ambos marcam: sim", probabilidade: 75 },
      { ...outro, mercado: "Ambos marcam: não", probabilidade: 25 },
    ]);
  });
  it("não duplica ambos marcam quando já está nos melhores mercados", () => {
    const existente = { ...jogo, mercado: "Ambos marcam: sim", probabilidade: 80 };
    const opcoes = incluirAmbosMarcam([existente], jogo, 2, 2);
    expect(opcoes.filter((o) => o.mercado === "Ambos marcam: sim")).toEqual([existente]);
    expect(opcoes.filter((o) => o.mercado === "Ambos marcam: não")).toHaveLength(1);
  });
  it("não inventa probabilidades quando não há dados de gols", () => {
    expect(incluirAmbosMarcam([], jogo, undefined, undefined)).toEqual([]);
    expect(incluirAmbosMarcam([], jogo, Number.NaN, 1)).toEqual([]);
  });
});