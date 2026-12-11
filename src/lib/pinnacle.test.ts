import { describe, it, expect } from "vitest";
import { acharEvento, comValorPinnacle, semMargem, valoresFutebol, valoresNBA, type EventoOddsApi } from "./pinnacle";

const ev: EventoOddsApi = { id: "x", sport_key: "soccer_epl", commence_time: "2026-12-12T15:00:00Z", home_team: "Arsenal", away_team: "Chelsea", bookmakers: [{ key: "pinnacle", markets: [
  { key: "h2h", outcomes: [{ name: "Arsenal", price: 2.0 }, { name: "Draw", price: 3.6 }, { name: "Chelsea", price: 3.9 }] },
  { key: "totals", outcomes: [{ name: "Over", price: 1.95, point: 2.5 }, { name: "Under", price: 1.95, point: 2.5 }] },
] }] };

describe("valor pela Pinnacle", () => {
  it("tira a margem", () => {
    const p = semMargem([1.95, 1.95]);
    expect(p[0]).toBeCloseTo(0.5, 6);
    expect(semMargem([2, 3.6, 3.9]).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 6);
  });
  it("futebol: compara a 99play com a odd justa", () => {
    const j = { id: 1, casa: "Arsenal", fora: "Chelsea", hora: "2026-12-12T15:00:00Z" };
    const achado = acharEvento([ev], "Arsenal", "Chelsea", j.hora)!;
    expect(achado.invertido).toBe(false);
    const v = valoresFutebol(j, achado.e, false, { eventoId: 9, casa: "Arsenal", fora: "Chelsea", um: 2.25, empate: 3.3, dois: 3.5, mercados: { "Mais de 2.5 gols": 2.15, "Menos de 2.5 gols": 1.7, "{C} ou empate": 1.4 } });
    const casa = v.find((x) => x.mercado === "Vitória Arsenal")!;
    expect(casa.ev).toBeGreaterThan(5); // 2,25 contra justa ~2,08
    expect(v.find((x) => x.mercado === "Mais de 2.5 gols")!.ev).toBeCloseTo(7.5, 0);
    expect(comValorPinnacle(v).map((x) => x.mercado)).toEqual(expect.arrayContaining(["Vitória Arsenal", "Mais de 2.5 gols"]));
    expect(comValorPinnacle(v).some((x) => x.mercado === "Menos de 2.5 gols")).toBe(false);
  });
  it("NBA: vencedor e total na mesma linha", () => {
    const e: EventoOddsApi = { ...ev, sport_key: "basketball_nba", home_team: "Boston Celtics", away_team: "Los Angeles Lakers", bookmakers: [{ key: "pinnacle", markets: [
      { key: "h2h", outcomes: [{ name: "Boston Celtics", price: 1.5 }, { name: "Los Angeles Lakers", price: 2.7 }] },
      { key: "totals", outcomes: [{ name: "Over", price: 1.9, point: 224.5 }, { name: "Under", price: 1.95, point: 224.5 }] }] }] };
    const v = valoresNBA({ id: "401", casa: "Boston Celtics", fora: "Los Angeles Lakers", hora: ev.commence_time }, e,
      { eventoId: 5, casa: "Boston Celtics", fora: "Los Angeles Lakers", linha: 224.5, mais: 2.05, menos: 1.8, vencedor: { "Boston Celtics": 1.45, "Los Angeles Lakers": 3.0 } });
    expect(v.map((x) => x.mercado).sort()).toEqual(["Mais de 224.5 pontos", "Menos de 224.5 pontos", "Vitória Boston Celtics", "Vitória Los Angeles Lakers"]);
    expect(v.find((x) => x.mercado === "Vitória Los Angeles Lakers")!.ev).toBeGreaterThan(5);
  });
});
