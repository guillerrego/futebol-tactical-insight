import { describe, expect, it } from "vitest";
import { chanceMaisAoVivo, lerAoVivoNBA, melhoresLinhasAoVivo, minutosJogadosNBA, possesNBA, projecaoAoVivoNBA } from "./nba-intervalo";

const stats = (fg: string, tres: string, ft: string, or: string, to: string) => [
  { name: "fieldGoalsMade-fieldGoalsAttempted", displayValue: fg }, { name: "threePointFieldGoalsMade-threePointFieldGoalsAttempted", displayValue: tres },
  { name: "freeThrowsMade-freeThrowsAttempted", displayValue: ft }, { name: "offensiveRebounds", displayValue: or }, { name: "turnovers", displayValue: to },
];
const summary = (casa: number, fora: number) => ({
  header: { competitions: [{ status: { period: 2, displayClock: "0.0", type: { state: "in", name: "STATUS_HALFTIME", shortDetail: "Halftime" } },
    competitors: [
      { id: "1", homeAway: "home", score: String(casa), team: { id: "1", displayName: "Boston Celtics" }, linescores: [{ value: 30 }, { value: casa - 30 }] },
      { id: "2", homeAway: "away", score: String(fora), team: { id: "2", displayName: "Atlanta Hawks" }, linescores: [{ value: 25 }, { value: fora - 25 }] },
    ] }] },
  boxscore: { teams: [{ team: { id: "1" }, statistics: stats("22-45", "8-20", "10-12", "5", "7") }, { team: { id: "2" }, statistics: stats("20-46", "6-18", "10-13", "6", "6") }] },
});

describe("análise ao vivo da NBA", () => {
  it("minutos jogados", () => {
    expect(minutosJogadosNBA(2, "0.0", true)).toBe(24);
    expect(minutosJogadosNBA(3, "6:00", false)).toBe(30);
    expect(minutosJogadosNBA(1, "45.5", false)).toBe(11.2);
  });
  it("lê o summary da ESPN no intervalo", () => {
    const j = lerAoVivoNBA(summary(62, 56))!;
    expect(j.intervalo).toBe(true);
    expect(j.minutos).toBe(24);
    expect(j.casa).toMatchObject({ nome: "Boston Celtics", pontos: 62, fga: 45, tpm: 8, fta: 12, oreb: 5, tov: 7, quartos: [30, 32] });
    expect(possesNBA(j.casa)).toBeCloseTo(52.28, 2);
  });
  it("projeta o fim misturando ao vivo e pré-jogo", () => {
    const j = lerAoVivoNBA(summary(62, 56))!;
    const p = projecaoAoVivoNBA(j, { casa: 116, fora: 110 })!;
    expect(p.ritmo).toBe(104); // (52,28 + 51,72) / 2 posses em 24 min
    expect(p.intensidade).toBe("alta");
    expect(p.casa.final).toBeGreaterThan(115);
    expect(p.casa.final).toBeLessThan(128);
    expect(p.total.desvio).toBe(12.7);
    expect(p.apertado).toBe(true);
    const melhores = melhoresLinhasAoVivo(p);
    expect(melhores.every((m) => m.prob >= 75)).toBe(true);
    expect(melhores.map((m) => m.mercado).some((n) => n.startsWith("Mais de"))).toBe(true);
    expect(melhores.some((m) => m.mercado.startsWith("Boston Celtics: "))).toBe(true);
  });
  it("sem projeção no 1º quarto ou fora de andamento", () => {
    const j = { ...lerAoVivoNBA(summary(62, 56))!, minutos: 8, intervalo: false };
    expect(projecaoAoVivoNBA(j, { casa: 116, fora: 110 })).toBeNull();
    expect(projecaoAoVivoNBA({ ...j, minutos: 30, estado: "post" }, { casa: 116, fora: 110 })).toBeNull();
  });
  it("chance pela normal", () => {
    expect(chanceMaisAoVivo(230, 12, 230)).toBe(50);
    expect(chanceMaisAoVivo(230, 12, 215.5)).toBeGreaterThan(85);
  });
});

describe("99play ao vivo × projeção", () => {
  it("só EV+ com 70% ou mais, nomes que a conferência entende", async () => {
    const { oportunidadesAoVivoNBA } = await import("./nba-intervalo");
    const p = projecaoAoVivoNBA(lerAoVivoNBA(summary(62, 56))!, { casa: 116, fora: 110 })!;
    const t = { eventoId: 5, casa: "Boston Celtics", fora: "Atlanta Hawks", linha: Math.round(p.total.final) + 0.5, mais: 1.85, menos: 1.95,
      variacoes: [{ linha: Math.round(p.total.final) - 14.5, mais: 1.3, menos: 3.4 }],
      times: [{ nome: "Boston Celtics", linha: Math.round(p.casa.final) - 9.5, mais: 1.35, menos: 3.1 }] };
    const ops = oportunidadesAoVivoNBA(p, t);
    expect(ops.length).toBeGreaterThan(0);
    expect(ops.every((o) => o.prob >= 70 && o.ev > 0)).toBe(true);
    expect(ops.some((o) => o.mercado === `Mais de ${Math.round(p.total.final) - 14.5} pontos`)).toBe(true);
    expect(ops.some((o) => o.mercado === `Boston Celtics: mais de ${Math.round(p.casa.final) - 9.5} pontos`)).toBe(true);
    expect(ops.some((o) => o.linha === t.linha)).toBe(false); // linha do meio (~50%) não entra
  });
});
