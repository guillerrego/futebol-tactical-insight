import { describe, expect, it } from "vitest";
import { lucroPorTipoNBA, tipoMercadoNBA } from "./lucro-por-tipo";

describe("tipo de mercado da NBA", () => {
  it("reconhece os nomes que o app gera", () => {
    expect(tipoMercadoNBA("Jalen Johnson · 15+ pontos")).toBe("Jogador · pontos");
    expect(tipoMercadoNBA("Jalen Johnson: 8+ rebotes")).toBe("Jogador · rebotes");
    expect(tipoMercadoNBA("Trae Young · 8+ assistências")).toBe("Jogador · assistências");
    expect(tipoMercadoNBA("Steph Curry · 3+ cestas de 3")).toBe("Jogador · cestas de 3");
    expect(tipoMercadoNBA("Atlanta Hawks: mais de 110.5 pontos")).toBe("Pontos do time");
    expect(tipoMercadoNBA("Mais de 220.5 pontos")).toBe("Total do jogo");
    expect(tipoMercadoNBA("Total do jogo: menos de 230.5 pontos")).toBe("Total do jogo");
    expect(tipoMercadoNBA("Vitória Atlanta Hawks")).toBe("Vencedor");
    expect(tipoMercadoNBA("qualquer coisa")).toBe("Outros");
    expect(tipoMercadoNBA("A + B", [{}, {}])).toBe("Múltiplas");
  });
});

describe("lucro por tipo", () => {
  it("soma só resolvidas e ordena pelo lucro", () => {
    const r = lucroPorTipoNBA([
      { mercado: "Mais de 220.5 pontos", odd: 1.9, valor: 1000, status: "ganhou" },
      { mercado: "Mais de 221.5 pontos", odd: 1.9, valor: 1000, status: "perdeu" },
      { mercado: "Fulano · 15+ pontos", odd: 1.5, valor: 2000, status: "perdeu" },
      { mercado: "Fulano · 15+ pontos", odd: 1.5, valor: 2000, status: "pendente" },
      { mercado: "Fulano · 15+ pontos", odd: 1.5, valor: 2000, status: "anulada" },
    ]);
    expect(r).toEqual([
      { tipo: "Total do jogo", resolvidas: 2, ganhou: 1, acerto: 50, apostado: 2000, lucro: -100, roi: -5 },
      { tipo: "Jogador · pontos", resolvidas: 1, ganhou: 0, acerto: 0, apostado: 2000, lucro: -2000, roi: -100 },
    ]);
  });
});

describe("tipo dos combinados", () => {
  it("pontos + rebotes é combinado", () => {
    expect(tipoMercadoNBA("Fulano · 25+ pontos + rebotes")).toBe("Jogador · combinados");
    expect(tipoMercadoNBA("Fulano · 30+ pontos + rebotes + assistências")).toBe("Jogador · combinados");
  });
});
