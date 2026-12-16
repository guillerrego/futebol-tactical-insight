import { describe, expect, it } from "bun:test";
import { compararIA, conferirCalculadora, lerIACalculadora, modeloAprendidoNBA, preverAprendida, type PalpiteCalculadoraConferido } from "./nba-pontuacao";

const linhas = [{ linha: 224.5, mais: 1.87, menos: 1.87 }, { linha: 230.5, mais: 2.4, menos: 1.53 }];
describe("IA e conta que aprende da calculadora", () => {
  it("lê a resposta da IA e só aceita linha enviada", () => {
    expect(lerIACalculadora('ok {"total": 219.5, "lado": "menos", "linha": 230.5, "confianca": "alta", "motivo": "x"}', linhas))
      .toEqual({ total: 219.5, lado: "menos", linha: 230.5, odd: 1.53, confianca: "alta", motivo: "x" });
    expect(lerIACalculadora('{"total": 219, "lado": "menos", "linha": 228.5}', linhas)).toBeNull();
  });
  it("sem jogos, a conta que aprende é igual à normal", () => {
    const m = modeloAprendidoNBA([]);
    expect(preverAprendida(m, { esperado: 220, linha: 228 })).toBe(220);
  });
  it("aprende que a linha da casa acerta mais que a conta", () => {
    const lista: PalpiteCalculadoraConferido[] = Array.from({ length: 80 }, (_, i) => {
      const esperado = 220, linha = 220 + ((i % 9) - 4) * 2, total = linha + ((i * 7) % 11) - 5;
      return { id: String(i), data: "", hora: "", jogo: "", esperado, desvio: 15, linha, total };
    });
    const m = modeloAprendidoNBA(lista);
    expect(m.pesos[3]).toBeGreaterThan(0.5);
    expect(m.erroModelo!).toBeLessThan(m.erroNormal!);
  });
  it("confere o lado da IA e compara", () => {
    const p = conferirCalculadora({ id: "1", data: "", hora: "", jogo: "", esperado: 220, desvio: 15, ia: { total: 218, lado: "menos", linha: 224.5, odd: 1.9, confianca: "media", motivo: "", geradoEm: "" } }, 210);
    expect(p.iaOk).toBe(true);
    const c = compararIA([p]);
    expect(c.acertosIA).toBe(1); expect(c.lucroIA).toBeCloseTo(0.9, 2);
  });
});

import { corrigirProjecaoNBA, type ProjecaoJogoNBA } from "./nba-pontuacao";
describe("projeção corrigida pela conta que aprende", () => {
  it("escala os pontos de cada time até o total novo e refaz as chances", () => {
    const p = { total: 200, desvio: 15, pontosCasa: 100, pontosFora: 100, linhas: [{ linha: 210.5, mais: 24, menos: 76 }],
      casa: { pontos: 100, desvio: 12, linhas: [] }, fora: { pontos: 100, desvio: 12, linhas: [] } } as unknown as ProjecaoJogoNBA;
    const c = corrigirProjecaoNBA(p, 220, 19);
    expect(c.total).toBe(220); expect(c.pontosCasa).toBe(110); expect(c.casa.pontos).toBe(110); expect(c.desvio).toBe(19);
    expect(c.linhas[0]!.mais).toBeGreaterThan(60);
  });
});
