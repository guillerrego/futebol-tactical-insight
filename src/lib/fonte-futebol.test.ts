import { describe, expect, it } from "vitest";
import { mensagemErroFonte, emLotes, naoComecou, dadosIncompletos } from "./fonte-futebol";

describe("erros da API-Football", () => {
  it("não trata resposta com erro como lista vazia", () => {
    expect(mensagemErroFonte(200, { requests: "You have reached the request limit for the day" })).toMatch(/diário/);
    expect(mensagemErroFonte(200, { rateLimit: "Too many requests" })).toMatch(/por minuto/);
    expect(mensagemErroFonte(429, [])).toMatch(/por minuto/);
    expect(mensagemErroFonte(200, { token: "Error/Missing application key" })).toMatch(/chave/);
    expect(mensagemErroFonte(200, { access: "Your subscription has been suspended" })).toMatch(/assinatura/);
    expect(mensagemErroFonte(200, { outro: "x" })).toMatch(/erro/);
    expect(mensagemErroFonte(503, [])).toMatch(/503/);
  });
  it("aceita respostas sem erro", () => {
    expect(mensagemErroFonte(200, [])).toBeNull();
    expect(mensagemErroFonte(200, {})).toBeNull();
    expect(mensagemErroFonte(200, undefined)).toBeNull();
  });
});

describe("consultas em lotes", () => {
  it("mantém a ordem e nunca passa do tamanho do lote ao mesmo tempo", async () => {
    let ativos = 0, pico = 0;
    const r = await emLotes([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      ativos++; pico = Math.max(pico, ativos);
      await new Promise((ok) => setTimeout(ok, 5));
      ativos--;
      return n * 2;
    });
    expect(r).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(pico).toBe(3);
  });
});

describe("andamento do jogo", () => {
  const agora = Date.parse("2026-11-30T19:00:00-03:00");
  it("renova só jogos que ainda não começaram", () => {
    expect(naoComecou("NS", "2026-11-30T21:00:00-03:00", agora)).toBe(true);
    expect(naoComecou("NS", "2026-11-30T14:30:00-03:00", agora)).toBe(false);
    expect(naoComecou("FT", "2026-11-30T21:00:00-03:00", agora)).toBe(false);
    expect(naoComecou("1H", "2026-11-30T18:30:00-03:00", agora)).toBe(false);
  });
});

describe("dados incompletos", () => {
  it("marca jogo sem previsão da fonte", () => {
    expect(dadosIncompletos({ percent: { casa: 0, empate: 0, fora: 0 }, lc: 0, lf: 0 })).toBe(true);
    expect(dadosIncompletos({})).toBe(true);
    expect(dadosIncompletos({ percent: { casa: 45, empate: 45, fora: 10 }, lc: 1.6, lf: 1.3 })).toBe(false);
    expect(dadosIncompletos({ percent: { casa: 0, empate: 50, fora: 50 }, lc: 0.8, lf: 1.25 })).toBe(false);
  });
});
