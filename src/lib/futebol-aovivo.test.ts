import { describe, expect, it } from "vitest";
import { lerJogoAoVivoFut, projetarAoVivoFut } from "./futebol-aovivo";

const stats = (id: number, esc: number, chutes: number, noGol: number) => ({ team: { id }, statistics: [
  { type: "Corner Kicks", value: esc }, { type: "Total Shots", value: chutes }, { type: "Shots on Goal", value: noGol }, { type: "Ball Possession", value: "55%" }, { type: "Fouls", value: 8 }, { type: "Yellow Cards", value: 1 }, { type: "Red Cards", value: null },
] });
const resp = (minuto: number, gc: number, gf: number, extra: object = {}) => ({
  fixture: { id: 9, status: { short: "2H", elapsed: minuto } }, teams: { home: { id: 1, name: "Flamengo" }, away: { id: 2, name: "Bahia" } },
  goals: { home: gc, away: gf }, score: {}, events: [{ time: { elapsed: 30 }, team: { id: 1 }, type: "Goal", detail: "Normal Goal", player: { name: "Pedro" } }],
  statistics: [stats(1, 5, 10, 5), stats(2, 2, 4, 1)], ...extra,
});

describe("futebol ao vivo", () => {
  it("lê placar, minuto, eventos e estatísticas", () => {
    const j = lerJogoAoVivoFut(resp(60, 1, 0))!;
    expect(j).toMatchObject({ minuto: 60, emAndamento: true, gc: 1, gf: 0, casa: "Flamengo" });
    expect(j.eventos[0]).toMatchObject({ minuto: 30, tipo: "gol", time: "casa", texto: "Pedro (Normal Goal)" });
    expect(j.stats!.casa).toMatchObject({ escanteios: 5, noGol: 5, posse: 55 });
  });
  it("projeta gols e escanteios até o fim com o ritmo de agora", () => {
    const p = projetarAoVivoFut(lerJogoAoVivoFut(resp(60, 1, 0))!, { lc: 1.5, lf: 1.0 })!;
    expect(p.restante).toBe(34);
    expect(p.ritmo).toBe(1); // 6 chutes no gol para ~5,5 esperados → ritmo 1,05, mostrado com 1 casa
    expect(p.linhasGols[0]!.linha).toBe(1.5);
    expect(p.linhasGols[0]!.mais).toBeGreaterThan(40);
    expect(p.escFinal).toBeGreaterThan(7);
    expect(p.motivos.some((m) => m.includes("Bahia perdendo"))).toBe(true);
  });
  it("sem projeção antes de começar", () => {
    expect(projetarAoVivoFut(lerJogoAoVivoFut(resp(0, 0, 0, { fixture: { id: 9, status: { short: "NS", elapsed: null } } }))!, { lc: 1.5, lf: 1 })).toBeNull();
  });
});
