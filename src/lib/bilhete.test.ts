import { describe, expect, it } from "bun:test";
import { lerBilhete, mercadoComNomesDoApp } from "./bilhete";
describe("bilhete da 99play", () => {
  it("lê a resposta da IA", () => {
    const r = lerBilhete('ok {"apostas":[{"valor":"10,00","oddTotal":3.62,"status":"pendente","pernas":[{"esporte":"futebol","casa":"Girona","fora":"Alavés","mercado":"Girona ou empate","odd":1.5},{"esporte":"nba","casa":"Cleveland Cavaliers","fora":"San Antonio Spurs","mercado":"Menos de 229,5 pontos","odd":1.55}]}]}');
    expect(r).toHaveLength(1); expect(r[0]!.valor).toBe(10); expect(r[0]!.pernas[1]!.mercado).toBe("Menos de 229.5 pontos"); expect(r[0]!.pernas[1]!.esporte).toBe("nba");
    expect(lerBilhete("não é bilhete")).toEqual([]);
  });
  it("troca os nomes dos times pelos do app", () => {
    expect(mercadoComNomesDoApp("Vitória Alavés", { casa: "Girona", fora: "Alavés" }, { casa: "Girona", fora: "Alaves" })).toBe("Vitória Alaves");
  });
});
