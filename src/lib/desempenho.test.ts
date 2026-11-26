import { describe, it, expect } from "vitest";
import { apostasDoPeriodo, balançoApostas, desempenhoPor, tipoMercado, type Aposta } from "./apostas";
const a = (mercado: string, status: string, odd = 2) => ({ mercado, status, odd, unidades: 1, unidade_centavos: 2222, pernas: null }) as any;
describe("desempenho", () => {
  it("reinicia em 26/11/2026 à meia-noite de Brasília sem apagar o histórico", () => {
    const historico = [
      { ...a("Mais de 1.5 gols", "ganhou"), criado_em: "2026-11-26T02:59:59Z" },
      { ...a("Mais de 1.5 gols", "perdeu"), criado_em: "2026-11-26T03:00:00Z" },
    ] as Aposta[];
    const periodo = apostasDoPeriodo(historico, "2026-11-26T03:00:00Z");
    expect(periodo).toHaveLength(1);
    expect(balançoApostas(periodo)).toMatchObject({ perdas: 2222, ganhos: 0, lucro: -2222 });
    expect(desempenhoPor(periodo, tipoMercado)[0]).toMatchObject({ apostas: 1, ganhou: 0, perdeu: 1 });
    expect(historico).toHaveLength(2);
    expect(apostasDoPeriodo(historico, null)).toHaveLength(2);
    expect(balançoApostas(apostasDoPeriodo(historico.slice(0, 1), "2026-11-26T03:00:00Z"))).toMatchObject({ apostado: 0, lucro: 0 });
  });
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
