import { describe, expect, it } from "vitest";
import { analiseApostas, calibracao, leituraCalibracao, resumoCalibracao } from "./calibracao";

describe("calibração", () => {
  const lista = [
    ...Array.from({ length: 10 }, (_, i) => ({ prob: 82, ok: i < 8 })), // disse 82%, acertou 80%
    ...Array.from({ length: 4 }, (_, i) => ({ prob: 91, ok: i < 2 })), // disse 91%, acertou 50%
    { prob: 88 }, // pendente
    { prob: 77, devolucao: true },
  ];
  it("agrupa por faixa e compara previsto com real, sem pendentes e devoluções", () => {
    const c = calibracao(lista);
    expect(c.map((f) => f.nome)).toEqual(["80–85%", "90–95%"]);
    expect(c[0]).toMatchObject({ palpites: 10, acertos: 8, prevista: 82, real: 80, diferenca: -2 });
    expect(c[1]).toMatchObject({ palpites: 4, real: 50, diferenca: -41 });
  });
  it("resume e só conclui com 30+ palpites", () => {
    const r = resumoCalibracao(lista)!;
    expect(r.palpites).toBe(14);
    expect(leituraCalibracao(r)).toMatch(/cedo/);
    expect(leituraCalibracao({ palpites: 40, diferenca: -5 })).toMatch(/otimistas/);
    expect(leituraCalibracao({ palpites: 40, diferenca: 1 })).toMatch(/batem/);
    expect(resumoCalibracao([])).toBeNull();
  });
});

describe("análise das apostas registradas", () => {
  it("calcula lucro, ROI, acerto, empate e lucro esperado pelo app", () => {
    const a = analiseApostas([
      { probabilidade: 80, odd: 1.5, valor: 1000, status: "ganhou" },
      { probabilidade: 80, odd: 1.5, valor: 1000, status: "perdeu" },
      { probabilidade: 0, odd: 2, valor: 1000, status: "ganhou" },
      { probabilidade: 90, odd: 1.2, valor: 1000, status: "pendente" },
      { probabilidade: 90, odd: 1.2, valor: 1000, status: "anulada" },
    ]);
    expect(a).toMatchObject({ resolvidas: 3, ganhou: 2, apostado: 3000, lucro: 500, roi: 16.7, chanceMedia: 80 });
    expect(a.lucroEsperado).toBe(400); // 2 × 1000 × (0,8 × 1,5 − 1)
    expect(a.empate).toBe(60); // 3 / (1,5 + 1,5 + 2)
  });
});
