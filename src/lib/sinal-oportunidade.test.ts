import { describe, expect, it } from "vitest";
import { mercadoDoSinal } from "./sinal-oportunidade";
import type { DadosAnalise } from "./analise-futebol";

const jogo: DadosAnalise = { casa: "A", fora: "B", hora: "2026-11-25T23:00:00Z", status: "NS", mercados: [{ nome: "A ou empate", prob: 75 }] };
const antes = Date.parse("2026-11-25T22:00:00Z");
describe("sinal de oportunidade", () => {
  it("sinaliza outros mercados com 75%, mas não com 74%", () => {
    expect(mercadoDoSinal(jogo, antes)).toEqual({ nome: "A ou empate", prob: 75 });
    expect(mercadoDoSinal({ ...jogo, mercados: [{ nome: "A ou empate", prob: 74 }] }, antes)).toBeNull();
  });
  it("sinaliza gols cruzados com 85%, mas não com 84%", () => {
    expect(mercadoDoSinal({ ...jogo, mercados: [], principais: [{ nome: "Menos de 4.5 gols", prob: 85 }] }, antes)?.prob).toBe(85);
    expect(mercadoDoSinal({ ...jogo, mercados: [], principais: [{ nome: "Menos de 4.5 gols", prob: 84 }] }, antes)).toBeNull();
  });
  it("não sinaliza no início ou depois do início, nem jogos encerrados ou adiados", () => {
    expect(mercadoDoSinal(jogo, Date.parse(jogo.hora))).toBeNull();
    expect(mercadoDoSinal(jogo, Date.parse(jogo.hora) + 1)).toBeNull();
    expect(mercadoDoSinal({ ...jogo, status: "FT" }, antes)).toBeNull();
    expect(mercadoDoSinal({ ...jogo, status: "PST" }, antes)).toBeNull();
  });
});