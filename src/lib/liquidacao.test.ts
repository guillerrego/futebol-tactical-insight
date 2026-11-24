import { describe, it, expect } from "vitest";
import { liquidarMercado as l, liquidarMultipla, podeConferirResultado } from "./liquidacao";
describe("prazo para conferir resultados", () => {
  it("só permite atualizar a partir de duas horas do início", () => {
    const hora = "2026-11-24T21:00:00Z";
    expect(podeConferirResultado(hora, Date.parse("2026-11-24T22:59:59.999Z"))).toBe(false);
    expect(podeConferirResultado(hora, Date.parse("2026-11-24T23:00:00Z"))).toBe(true);
    expect(podeConferirResultado(hora, Date.parse("2026-11-24T23:00:01Z"))).toBe(true);
  });
  it("não atualiza quando o horário não é conhecido", () => {
    expect(podeConferirResultado(null, Date.now())).toBe(false);
    expect(podeConferirResultado("inválido", Date.now())).toBe(false);
  });
});
describe("liquidarMercado", () => {
  it("total de gols", () => { expect(l("Mais de 2.5 gols", "A", "B", 2, 1)).toBe("ganhou"); expect(l("Menos de 5.5 gols", "A", "B", 4, 2)).toBe("perdeu"); });
  it("gols por time", () => { expect(l("Lens: Mais de 0.5 gols", "Lens", "B", 0, 3)).toBe("perdeu"); expect(l("B: Menos de 2.5 gols", "A", "B", 0, 2)).toBe("ganhou"); });
  it("ambos marcam", () => { expect(l("Ambos marcam: sim", "A", "B", 1, 1)).toBe("ganhou"); expect(l("Ambos marcam: não", "A", "B", 1, 1)).toBe("perdeu"); });
  it("resultado", () => { expect(l("A ou empate", "A", "B", 1, 1)).toBe("ganhou"); expect(l("Vitória B", "A", "B", 1, 1)).toBe("perdeu"); });
  it("mercado desconhecido fica pendente", () => { expect(l("Escanteios", "A", "B", 1, 1)).toBeNull(); });
});

describe("liquidarMultipla", () => {
  const m = new Map([[1, { casa: "A", fora: "B", gols_casa: 2, gols_fora: 1 }], [2, { casa: "C", fora: "D", gols_casa: 0, gols_fora: 0 }]]);
  it("ganha só se todas ganham", () => { expect(liquidarMultipla([{ fixture_id: 1, mercado: "Mais de 1.5 gols" }, { fixture_id: 2, mercado: "Menos de 2.5 gols" }], m)).toBe("ganhou"); });
  it("perde se uma perde, mesmo com jogo sem placar", () => { expect(liquidarMultipla([{ fixture_id: 2, mercado: "Ambos marcam: sim" }, { fixture_id: 9, mercado: "Mais de 0.5 gols" }], m)).toBe("perdeu"); });
  it("fica pendente se falta placar", () => { expect(liquidarMultipla([{ fixture_id: 1, mercado: "Mais de 1.5 gols" }, { fixture_id: 9, mercado: "Mais de 0.5 gols" }], m)).toBeNull(); });
});
