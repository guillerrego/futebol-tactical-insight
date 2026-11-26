import { describe, it, expect } from "vitest";
import { desempenhoPor, tipoMercado } from "./apostas";
const a = (mercado: string, status: string, odd = 2) => ({ mercado, status, odd, unidades: 1, unidade_centavos: 2222, pernas: null }) as any;
describe("desempenho", () => {
  it("agrupa tipos de mercado sem nomes de times", () => {
    expect(tipoMercado(a("Mais de 1.5 gols", "ganhou"))).toBe("Mais de gols");
    expect(tipoMercado(a("Benfica marca", "ganhou"))).toBe("Time marca / não marca");
    expect(tipoMercado({ mercado: "x", pernas: [] } as any)).toBe("Múltipla");
  });
  it("soma lucro e acerto, ignorando pendentes", () => {
    const [l] = desempenhoPor([a("Mais de 1.5 gols", "ganhou"), a("Mais de 2.5 gols", "perdeu"), a("Mais de 0.5 gols", "pendente")], tipoMercado);
    expect(l).toMatchObject({ apostas: 2, ganhou: 1, perdeu: 1, acerto: 50, lucro: 0, roi: 0 });
  });
});
