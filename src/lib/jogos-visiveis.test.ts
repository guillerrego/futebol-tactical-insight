import { describe, expect, it } from "vitest";
import { jogoVisivel } from "./jogos-visiveis";

const hora = "2026-11-26T20:00:00Z";
const agora = Date.parse("2026-11-26T21:56:00Z");

describe("partidas visíveis na lista", () => {
  it("retira partidas com placar guardado mesmo com status NS desatualizado", () => {
    expect(jogoVisivel({ hora, status: "NS", placar: "1 × 1" }, agora)).toBe(false);
    expect(jogoVisivel({ hora, status: "NS", placar: "0 × 0" }, agora)).toBe(false);
    expect(jogoVisivel({ hora, status: "NS", placar: null }, agora)).toBe(true);
  });

  it.each(["FT", "AET", "PEN", "AWD", "WO", "CANC", "ABD"])("retira o status %s mesmo sem placar", (status) => {
    expect(jogoVisivel({ hora, status, placar: null }, agora)).toBe(false);
  });

  it("retira a partida ao completar duas horas do início sem depender de nova resposta", () => {
    const jogo = { hora, status: "NS", placar: null };
    expect(jogoVisivel(jogo, Date.parse("2026-11-26T21:59:59Z"))).toBe(true);
    expect(jogoVisivel(jogo, Date.parse("2026-11-26T22:00:00Z"))).toBe(false);
  });

  it("mantém partidas futuras sem resultado", () => {
    expect(jogoVisivel({ hora: "2026-11-27T01:00:00Z", status: "NS", placar: null }, agora)).toBe(true);
  });
});