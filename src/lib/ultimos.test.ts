import { describe, expect, it } from "vitest";
import { mediaComPeso, resumoUltimos, type Resultado } from "./ultimos";
import { IDS } from "./ultimos.server";

const r = (dia: number, casa_id: number, fora_id: number, gc: number, gf: number): Resultado =>
  ({ data: `2026-11-${String(dia).padStart(2, "0")}`, casa_id, casa: `T${casa_id}`, fora_id, fora: `T${fora_id}`, gols_casa: gc, gols_fora: gf });

describe("resumoUltimos", () => {
  it("usa só os 7 jogos mais recentes do time", () => {
    const rows = Array.from({ length: 10 }, (_, i) => r(i + 1, 1, 2, 1, 0));
    const u = resumoUltimos(rows, 1);
    expect(u.jogos.length).toBe(7);
    expect(u.jogos[0]?.data).toBe("2026-11-10");
  });
  it("conta vitória como visitante pelo ponto de vista do time", () => {
    const u = resumoUltimos([r(1, 2, 1, 0, 2)], 1);
    expect(u.v).toBe(1);
    expect(u.golsPro).toBe(2);
  });
});

describe("média com peso", () => {
  it("usa até 10 jogos, com os recentes valendo mais", () => {
    const rows = Array.from({ length: 12 }, (_, i) => r(i + 1, 1, 2, i >= 9 ? 3 : 0, 0));
    const u = resumoUltimos(rows, 1);
    expect(u.jogos.length).toBe(7);
    expect(u.mediaPeso?.jogos).toBe(10);
    // 3 gols nos 3 jogos mais recentes: média com peso acima da simples (0,9).
    expect(u.mediaPeso!.pro).toBeGreaterThan(0.9);
    expect(u.mediaPeso!.contra).toBe(0);
  });
  it("com gols iguais em todos, dá a própria média", () => {
    expect(mediaComPeso(Array.from({ length: 10 }, () => ({ gp: 2, gc: 1 })))).toEqual({ pro: 2, contra: 1, jogos: 10 });
    expect(mediaComPeso([])).toBeUndefined();
  });
});

describe("campeonatos cobertos", () => {
  it("inclui as ligas nova-americanas, europeias e a Europa League pedidas", () => {
    for (const id of [128, 239, 61, 207, 94, 3]) expect(IDS).toContain(id);
  });
  it("inclui a Liga MX, que contém a fase Apertura", () => {
    expect(IDS).toContain(262);
  });
  it("inclui Championship, Bundesliga 2 e a Pro League da Arábia Saudita", () => {
    for (const id of [40, 79, 307]) expect(IDS).toContain(id);
  });
  it("inclui a Superliga da Dinamarca e a MLS", () => {
    for (const id of [119, 253]) expect(IDS).toContain(id);
    for (const id of [143, 81, 45, 137, 48]) expect(IDS).toContain(id); // Copa do Rei, DFB-Pokal, FA Cup, Coppa Italia e EFL Cup
  });
  it("mantém as ligas que já estavam", () => {
    for (const id of [71, 72, 2, 140, 78, 39, 13, 11, 135, 475, 73]) expect(IDS).toContain(id);
  });
});
