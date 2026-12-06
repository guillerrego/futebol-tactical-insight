import { describe, expect, it } from "vitest";
import { ajustarMercadoPorConfronto, estiloFormacao, pilaresFutebol } from "./pilares-futebol";
import { calcularMercados } from "./mercados";

const raw = {
  predictions: { percent: { home: "50%", draw: "25%", away: "25%" } },
  comparison: { form: { home: "70%", away: "30%" }, att: { home: "60%", away: "40%" }, def: { home: "55%", away: "45%" } },
  teams: {
    home: { last_5: { goals: { for: { average: "2.0" }, against: { average: "0.8" } } }, league: { form: "WWDWL", lineups: [{ formation: "4-3-3", played: 10 }], fixtures: { played: { total: 15 } }, clean_sheet: { total: 3 }, failed_to_score: { total: 2 }, goals: { for: { average: { home: "1.8" } }, against: { average: { home: "0.9" } } } } },
    away: { last_5: { goals: { for: { average: "1.4" }, against: { average: "1.6" } } }, league: { form: "LDLWD", lineups: [{ formation: "4-2-3-1", played: 9 }], fixtures: { played: { total: 15 } }, clean_sheet: { total: 2 }, failed_to_score: { total: 3 }, goals: { for: { average: { away: "1.1" } }, against: { average: { away: "1.5" } } } } },
  },
};

describe("5 pontos do futebol", () => {
  it("gera os 5 pontos e um ajuste limitado a favor de quem está melhor", () => {
    const r = pilaresFutebol(raw, "Flamengo", "Bahia", { casa: 1, fora: 3 }, [{ data: "2025-01-01", gc: 2, gf: 0 }], undefined, 1.65, 1.0);
    expect(r.pilares.map((p) => p.nome)).toEqual(["Escalações e desfalques", "Retrospecto e fase", "Poder ofensivo e defensivo", "Confronto direto", "Duelo tático"]);
    expect(r.ajuste.vitoria).toBeGreaterThan(0);
    expect(r.ajuste.vitoria).toBeLessThanOrEqual(6);
    expect(r.ajuste.fatorCasa).toBeGreaterThanOrEqual(0.88);
    expect(r.ajuste.fatorCasa).toBeLessThanOrEqual(1.12);
    expect(r.pilares[1]!.texto).toContain("Flamengo VVEVD");
    expect(r.pilares[4]!.texto).toContain("4-3-3 (ofensiva)");
  });
  it("estilo das formações", () => {
    expect(estiloFormacao("5-3-2")).toBe("defensiva");
    expect(estiloFormacao("4-3-3")).toBe("ofensiva");
    expect(estiloFormacao("4-4-2")).toBe("equilibrada");
  });
  it("ajuste entra nas probabilidades dos mercados", () => {
    const sem = calcularMercados(raw, "Flamengo", "Bahia", 0);
    const com = calcularMercados(raw, "Flamengo", "Bahia", 0, { vitoria: 5, fatorCasa: 1.1, fatorFora: 1 });
    const p = (l: typeof sem, n: string) => l.find((m) => m.nome === n)!.prob;
    expect(p(com, "Vitória Flamengo")).toBe(55);
    expect(p(com, "Vitória Bahia")).toBe(20);
    expect(p(com, "Mais de 1.5 gols")).toBeGreaterThan(p(sem, "Mais de 1.5 gols"));
  });
  it("confronto direto puxa o mercado para o que aconteceu", () => {
    expect(ajustarMercadoPorConfronto("Mais de 2.5 gols", 60, "A", "B", [{ gc: 3, gf: 1 }, { gc: 2, gf: 2 }, { gc: 1, gf: 2 }, { gc: 4, gf: 0 }, { gc: 2, gf: 1 }])).toBe(65);
  });
});
