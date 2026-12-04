import { describe, expect, it } from "vitest";
import { clvPct, oddFechamentoFutebol, oddFechamentoNBA, resumoCLV } from "./clv";
import { valorSugerido } from "./stake";
import { categoriaDaSelecao, chanceCorrigida } from "./calibracao";
import { tipoMercadoFutebol } from "./lucro-por-tipo";

describe("odd de fechamento", () => {
  const odds = { eventoId: 1, casa: "Flamengo RJ", fora: "Palmeiras SP", um: 2.1, empate: 3.3, dois: 3.5, mercados: { "Vitória {C}": 2.1, "{C} ou empate": 1.3, "Mais de 2.5 gols": 2.0 } };
  it("futebol com os nomes do app", () => {
    const f = { casa: "Flamengo", fora: "Palmeiras", odds };
    expect(oddFechamentoFutebol("Vitória Flamengo", f)).toBe(2.1);
    expect(oddFechamentoFutebol("Flamengo ou empate", f)).toBe(1.3);
    expect(oddFechamentoFutebol("Mais de 2.5 gols", f)).toBe(2.0);
    expect(oddFechamentoFutebol("Empate", f)).toBe(3.3);
    expect(oddFechamentoFutebol("Ambos marcam: sim", f)).toBeNull();
  });
  it("NBA: total, variação e pontos de time", () => {
    const t = { eventoId: 9, casa: "Boston Celtics", fora: "Atlanta Hawks", linha: 225.5, mais: 1.87, menos: 1.93,
      variacoes: [{ linha: 220.5, mais: 1.55, menos: 2.4 }], times: [{ nome: "Boston Celtics", linha: 115.5, mais: 1.85, menos: 1.95, variacoes: [{ linha: 110.5, mais: 1.45, menos: 2.6 }] }] };
    expect(oddFechamentoNBA("Mais de 225.5 pontos", t)).toBe(1.87);
    expect(oddFechamentoNBA("Total do jogo: menos de 220.5 pontos", t)).toBe(2.4);
    expect(oddFechamentoNBA("Boston Celtics: mais de 110.5 pontos", t)).toBe(1.45);
    expect(oddFechamentoNBA("Celtics: menos de 115.5 pontos", t)).toBe(1.95);
    expect(oddFechamentoNBA("Fulano · 20+ pontos", t)).toBeNull();
  });
  it("CLV e resumo", () => {
    expect(clvPct(1.9, 1.8)).toBe(5.6);
    expect(resumoCLV([5.6, -2, 1])).toEqual({ apostas: 3, media: 1.5, bateu: 2, pctBateu: 66.7 });
    expect(resumoCLV([])).toBeNull();
  });
});

describe("valor sugerido (Kelly 1/4, máx 2%)", () => {
  it("calcula e limita", () => {
    // 60% na odd 2: Kelly 20% → 1/4 = 5% → limite 2% de R$ 1.000 = R$ 20
    expect(valorSugerido(100_000, 60, 2)).toEqual({ centavos: 2000, kelly: 20, fracao: 2 });
    // 72% na odd 1,45: Kelly 9,8% → 1/4 = 2,4% → limite 2% = R$ 20
    expect(valorSugerido(100_000, 72, 1.45)?.centavos).toBe(2000);
    // 72% na odd 1,40: Kelly 2% → 1/4 = 0,5% = R$ 5
    expect(valorSugerido(100_000, 72, 1.4)).toEqual({ centavos: 500, kelly: 2, fracao: 0.5 });
  });
  it("sem valor = não apostar", () => {
    expect(valorSugerido(100_000, 50, 1.8)).toEqual({ centavos: 0, kelly: -12.5, fracao: 0 });
    expect(valorSugerido(0, 80, 1.5)).toBeNull();
  });
});

describe("correção pela calibração", () => {
  const faixas = [{ nome: "80–85%", de: 80, ate: 85, palpites: 150, acertos: 108, prevista: 82, real: 72, diferenca: -10 }];
  it("puxa para baixo conforme a amostra", () => {
    expect(chanceCorrigida(82, faixas)).toBe(74.5); // −10 × 150/200
    expect(chanceCorrigida(76, faixas)).toBe(76);
    expect(chanceCorrigida(82, undefined)).toBe(82);
  });
  it("sobe no máximo 3 pontos", () => {
    expect(chanceCorrigida(82, [{ ...faixas[0]!, real: 95, diferenca: 13 }])).toBe(85);
  });
  it("categoria pela seleção", () => {
    expect(categoriaDaSelecao(1234567, "Vitória Flamengo")).toBe("futebol");
    expect(categoriaDaSelecao(401000000, "Fulano · 20+ pontos")).toBe("nbaJogadores");
    expect(categoriaDaSelecao(401000000, "Mais de 220.5 pontos")).toBe("nbaTotais");
  });
});

describe("tipo de mercado do futebol", () => {
  it("agrupa pelos nomes do app", () => {
    expect(tipoMercadoFutebol("Flamengo: Mais de 0.5 gols")).toBe("Gols de time");
    expect(tipoMercadoFutebol("Mais de 1.5 gols")).toBe("Gols do jogo · mais de");
    expect(tipoMercadoFutebol("Menos de 3.5 gols")).toBe("Gols do jogo · menos de");
    expect(tipoMercadoFutebol("Ambos marcam: sim")).toBe("Ambos marcam");
    expect(tipoMercadoFutebol("Vitória Flamengo")).toBe("Vitória");
    expect(tipoMercadoFutebol("Flamengo ou empate")).toBe("Chance dupla");
    expect(tipoMercadoFutebol("Flamengo ou Palmeiras (sem empate)")).toBe("Chance dupla");
    expect(tipoMercadoFutebol("Handicap Flamengo -1.5")).toBe("Handicap");
    expect(tipoMercadoFutebol("Flamengo marca 2+")).toBe("Time marca / não marca");
    expect(tipoMercadoFutebol("A + B", [{}, {}])).toBe("Múltiplas");
  });
});
