import { describe, expect, it } from "vitest";
import { funcaoJogadorNBA, posicaoPT } from "./nba-funcoes";

const jogos = (pts: number, reb: number, ast: number, tres: number) => Array.from({ length: 5 }, () => ({ pts, reb, ast, tres, min: 30 }));

describe("função do jogador", () => {
  it("pivô reboteiro: só rebotes", () => {
    const f = funcaoJogadorNBA(jogos(10, 11, 2, 0), "Pivô")!;
    expect(f.habilidades).toEqual(["reb"]);
    expect(f.estats).toEqual(["reb"]);
    expect(f.rotulo).toBe("Reboteiro");
    expect(f.posicao).toBe("Pivô");
  });
  it("armador pontuador e passador: pontos, assistências e pontos + assistências", () => {
    const f = funcaoJogadorNBA(jogos(26, 4, 8, 2))!;
    expect(f.habilidades.sort()).toEqual(["ast", "pts"]);
    expect(f.estats.sort()).toEqual(["ast", "pa", "pts"]);
  });
  it("chutador de 3 libera pontos junto", () => {
    expect(funcaoJogadorNBA(jogos(12, 3, 2, 3.5))!.estats).toEqual(["tres", "pts"]);
  });
  it("traduz a posição", () => {
    expect(posicaoPT("SF")).toBe("Ala");
    expect(posicaoPT("C")).toBe("Pivô");
    expect(posicaoPT(undefined)).toBeUndefined();
  });
});
