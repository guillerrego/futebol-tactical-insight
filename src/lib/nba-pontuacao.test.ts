import { describe, it, expect } from "vitest";
import { pontuacaoDoTime, temporadaNBA } from "./nba-pontuacao";

const p = (feitos: number, dia: number, adversario = "X") => ({ id: String(dia), hora: `2026-11-${String(dia).padStart(2, "0")}T00:00:00Z`, adversario, casa: dia % 2 === 0, feitos, sofridos: 100 });

describe("menor e maior pontuação da temporada", () => {
  it("acha o menor, o maior e a média", () => {
    const r = pontuacaoDoTime([p(110, 6), p(98, 5, "Celtics"), p(131, 4, "Lakers"), p(98, 3), p(120, 2)]);
    expect(r.jogos).toBe(5);
    expect(r.media).toBe(111.4);
    expect(r.menor).toMatchObject({ pontos: 98, adversario: "Celtics" }); // empate: o mais recente
    expect(r.maior).toMatchObject({ pontos: 131, adversario: "Lakers" });
  });
  it("sem jogos", () => {
    expect(pontuacaoDoTime([])).toEqual({ jogos: 0, media: 0, menor: null, maior: null });
  });
  it("temporada da ESPN", () => {
    expect(temporadaNBA("2026-12-07T00:00:00Z")).toBe(2027);
  });
});
