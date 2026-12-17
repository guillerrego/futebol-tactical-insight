import { describe, expect, it } from "bun:test";
import { acharJogoVelvet, oddVelvet, type EventoVelvet } from "./odds-velvet";

const fut: EventoVelvet = { id: 1, startDate: "2026-12-17T20:00:00Z", competitors: [{ name: "Napoli" }, { name: "Fiorentina" }], markets: [
  { name: "Vencedor do encontro", odds: [{ label: "1", price: 4.44 }, { label: "Empate", price: 3.35 }, { label: "2", price: 1.8 }] },
  { name: "Chance dupla", odds: [{ label: "1 ou empate", price: 1.94 }, { label: "1 ou 2", price: 1.3 }, { label: "Empate ou 2", price: 1.18 }] },
  { name: "Total de gols", odds: [{ label: "Mais de 2,5", price: 1.64 }, { label: "Menos de 2,5", price: 2.2 }, { label: "Mais de 2,25", price: 1.42 }] },
  { name: "Ambas equipes marcam", odds: [{ label: "Sim", price: 1.34 }, { label: "Não", price: 2.87 }] },
  { name: "1 para marcar", odds: [{ label: "Sim", price: 1.34 }, { label: "Não", price: 2.87 }] },
  { name: "2 - Total de Gols", odds: [{ label: "Mais de 1,5", price: 1.78 }] },
  { name: "Handicap", odds: [{ label: "1 (+1,5)", price: 1.23 }, { label: "1 (+1)", price: 1.4 }] },
  { name: "1x2 e ambas equipes marcam", odds: [{ label: "1 e sim", price: 4.4 }] },
] };
const nba: EventoVelvet = { id: 2, startDate: "2026-12-17T00:00:00Z", competitors: [{ name: "Boston Celtics" }, { name: "Washington Wizards" }], markets: [
  { name: "Vencedor (incluindo Prorrogação)", odds: [{ label: "1", price: 1.15 }, { label: "2", price: 4.3 }] },
  { name: "Total  (incluindo Prorrogação)", odds: [{ label: "Mais de 218,5", price: 1.86 }, { label: "Menos de 218,5", price: 1.86 }] },
  { name: "1 Pontos Totais (incluindo Prorrogação)", odds: [{ label: "Mais de 112,5", price: 1.64 }] },
  { name: "Pontos (incluindo Prorrogação)", odds: [{ label: "Jayson Tatum — Jayson Tatum (BOS) mais 24,5", price: 1.5 }, { label: "Jayson Tatum — Jayson Tatum (BOS) mais 29,5", price: 2.4 }] },
  { name: "Pts-Reb-Ast (incluindo Prorrogação)", odds: [{ label: "Jayson Tatum — Jayson Tatum (BOS) mais 39,5", price: 1.7 }] },
  { name: "Rebotes Mais de/Menos de (incluindo Prorrogação)", odds: [{ label: "Nikola Vučević — Nikola Vučević (BOS) mais 9,5", price: 1.8 }, { label: "Nikola Vučević — Nikola Vučević (BOS) menos 9,5", price: 1.9 }] },
  { name: "Handicap (incluindo Prorrogação)", odds: [{ label: "1 (-8,5)", price: 1.57 }, { label: "2 (+8,5)", price: 2.3 }] },
] };

describe("Velvet", () => {
  it("futebol com os nomes do app", () => {
    const o = (m: string) => oddVelvet(fut, "futebol", "Napoli", "Fiorentina", m);
    expect(o("Vitória Napoli")).toBe(4.44);
    expect(o("Empate")).toBe(3.35);
    expect(o("Napoli ou empate")).toBe(1.94);
    expect(o("Fiorentina ou empate")).toBe(1.18);
    expect(o("Mais de 2.5 gols")).toBe(1.64);
    expect(o("Ambos marcam: sim")).toBe(1.34);
    expect(o("Napoli marca")).toBe(1.34);
    expect(o("Fiorentina: Mais de 1.5 gols")).toBe(1.78);
    expect(o("Handicap Napoli +1.5")).toBe(1.23);
    expect(o("Vitória Napoli e ambos marcam")).toBe(4.4);
  });
  it("NBA", () => {
    const o = (m: string) => oddVelvet(nba, "nba", "Boston Celtics", "Washington Wizards", m);
    expect(o("Mais de 218.5 pontos")).toBe(1.86);
    expect(o("Boston Celtics: Mais de 112.5 pontos")).toBe(1.64);
    expect(o("Vitória Washington Wizards")).toBe(4.3);
    expect(o("Handicap Boston Celtics -8.5")).toBe(1.57);
    expect(o("Handicap Washington Wizards +8.5")).toBe(2.3);
  });
  it("NBA com minúsculas como nas listas", () => {
    expect(oddVelvet(nba, "nba", "Boston Celtics", "Washington Wizards", "Washington Wizards: mais de 112.5 pontos")).toBeUndefined();
    expect(oddVelvet(nba, "nba", "Boston Celtics", "Washington Wizards", "Boston Celtics: mais de 112.5 pontos")).toBe(1.64);
  });
  it("jogadores", () => {
    const o = (m: string) => oddVelvet(nba, "nba", "Boston Celtics", "Washington Wizards", m);
    expect(o("Jayson Tatum · 25+ pontos")).toBe(1.5);
    expect(o("Jayson Tatum: 30+ pontos")).toBe(2.4);
    expect(o("Jayson Tatum · 40+ pontos + rebotes + assistências")).toBe(1.7);
    expect(o("Nikola Vucevic · 10+ rebotes")).toBe(1.8);
    expect(o("Jayson Tatum · 27+ pontos")).toBeUndefined();
  });
  it("acha o jogo pelo nome e hora", () => {
    expect(acharJogoVelvet([fut, nba], "SSC Napoli", "Fiorentina", "2026-12-17T20:00:00Z")?.id).toBe(1);
    expect(acharJogoVelvet([fut], "Napoli", "Fiorentina", "2026-12-20T20:00:00Z")).toBeNull();
  });
});

import { graficoJogadorNBA } from "./nba-jogadores";
describe("gráfico de palitos", () => {
  it("últimos 10, do mais antigo ao mais recente", () => {
    const jogos = Array.from({ length: 12 }, (_, i) => ({ jogo: String(i), hora: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`, min: 30, pts: i, reb: 1, ast: 2, tres: 0 }));
    const g = graficoJogadorNBA([...jogos].reverse(), "pts");
    expect(g).toHaveLength(10);
    expect(g[0]!.valor).toBe(2);
    expect(g[9]!.valor).toBe(11);
    expect(graficoJogadorNBA(jogos, "pra")[9]!.valor).toBe(14);
  });
});

import { palitosFutebol } from "./palitos-futebol";
describe("palitos do futebol", () => {
  const u = (jogos: [number, number][]) => ({ jogos: [], dez: jogos.map(([gp, gc], i) => ({ data: `2026-12-${String(20 - i).padStart(2, "0")}`, adversario: "X", mandante: true, gp, gc, r: (gp > gc ? "V" : gp === gc ? "E" : "D") as "V" | "E" | "D" })), v: 0, e: 0, d: 0, golsPro: 0, golsContra: 0, over25: 0, ambos: 0 });
  const casa = u([[2, 1], [0, 0], [3, 2]]), fora = u([[1, 1], [0, 2]]);
  it("gols do jogo: um gráfico por time", () => {
    const g = palitosFutebol("Mais de 2.5 gols", "Flamengo", "Palmeiras", casa, fora);
    expect(g).toHaveLength(2);
    expect(g[0]!.jogos.map((j) => j.ok)).toEqual([true, false, true]);
    expect(g[0]!.linha).toBe(2.5);
  });
  it("mercado de um time: só ele", () => {
    const g = palitosFutebol("Palmeiras: Mais de 0.5 gols", "Flamengo", "Palmeiras", casa, fora);
    expect(g).toHaveLength(1);
    expect(g[0]!.jogos.map((j) => j.valor)).toEqual([0, 1]);
    expect(palitosFutebol("Flamengo ou empate", "Flamengo", "Palmeiras", casa, fora)[0]!.jogos.map((j) => j.ok)).toEqual([true, true, true]);
  });
  it("escanteios sem gráfico", () => {
    expect(palitosFutebol("Escanteios: Mais de 9.5", "Flamengo", "Palmeiras", casa, fora)).toHaveLength(0);
  });
});

import { lerDetalheFut } from "./palitos-especiais.functions";
import { palitosEspeciaisFut } from "./palitos-futebol";
describe("palitos de 1º tempo, escanteios e cartões", () => {
  it("lê o detalhe do jogo da API", () => {
    const d = lerDetalheFut({ fixture: { id: 1, status: { short: "FT" } }, teams: { home: { id: 10 }, away: { id: 20 } }, score: { halftime: { home: 1, away: 0 } }, goals: { home: 2, away: 1 },
      statistics: [{ team: { id: 10 }, statistics: [{ type: "Corner Kicks", value: 6 }, { type: "Yellow Cards", value: 2 }, { type: "Red Cards", value: null }] }, { team: { id: 20 }, statistics: [{ type: "Corner Kicks", value: 3 }, { type: "Yellow Cards", value: 1 }] }],
      events: [{ type: "Card", time: { elapsed: 30 }, team: { id: 10 } }, { type: "Card", time: { elapsed: 70 }, team: { id: 20 } }, { type: "Goal", time: { elapsed: 10 }, team: { id: 10 } }] });
    expect(d).toEqual({ ht: [1, 0], ft: [2, 1], esc: [6, 3], car: [2, 1], car1: [1, 0], casaId: 10, foraId: 20 });
  });
  it("monta os gráficos", () => {
    const g = { data: "2026-12-10", gp1: 1, gc1: 0, gp2: 1, gc2: 1, esc: 9, car: 3, car1: 1, car2: 2 };
    const dados = { casa: [g, { ...g, esc: 12, gp1: 0 }], fora: [g] };
    expect(palitosEspeciaisFut("Escanteios: Mais de 9.5", "A", "B", dados)[0]!.jogos.map((j) => j.ok)).toEqual([false, true]);
    expect(palitosEspeciaisFut("1º tempo: Mais de 0.5 gols", "A", "B", dados)[0]!.jogos.map((j) => j.valor)).toEqual([1, 0]);
    expect(palitosEspeciaisFut("Cartões: Menos de 4.5", "A", "B", dados)).toHaveLength(2);
    expect(palitosEspeciaisFut("Mais de 2.5 gols", "A", "B", dados)).toHaveLength(0);
  });
});

import { acertouEspecial, mercadosSegundoTempo } from "./futebol-especiais";
import { lerEvento99 } from "./odds-99play";
describe("2º tempo", () => {
  it("chance, leitura da odd e conferência", () => {
    const m = mercadosSegundoTempo(1.4, 1.1);
    expect(m.find((x) => x.nome === "2º tempo: Mais de 0.5 gols")!.prob).toBeGreaterThan(70);
    const o = lerEvento99({ id: 1, competitors: [{ name: "A" }, { name: "B" }], markets: [{ name: "2º tempo - total de gols", odds: [{ label: "Mais de 1,5", price: 1.9 }, { label: "Menos de 1,5", price: 1.85 }] }] });
    expect(o!.mercados!["2º tempo: Mais de 1.5 gols"]).toBe(1.9);
    expect(acertouEspecial("2º tempo: Mais de 1.5 gols", { gc2t: 1, gf2t: 1 })).toBe(true);
    expect(acertouEspecial("2º tempo: Menos de 0.5 gols", { gc2t: 0, gf2t: 1 })).toBe(false);
  });
});
