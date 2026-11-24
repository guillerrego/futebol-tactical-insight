import { describe, it, expect } from "vitest";
import { liquidarMercado as l } from "./liquidacao";
describe("liquidarMercado", () => {
  it("total de gols", () => { expect(l("Mais de 2.5 gols", "A", "B", 2, 1)).toBe("ganhou"); expect(l("Menos de 5.5 gols", "A", "B", 4, 2)).toBe("perdeu"); });
  it("gols por time", () => { expect(l("Lens: Mais de 0.5 gols", "Lens", "B", 0, 3)).toBe("perdeu"); expect(l("B: Menos de 2.5 gols", "A", "B", 0, 2)).toBe("ganhou"); });
  it("ambos marcam", () => { expect(l("Ambos marcam: sim", "A", "B", 1, 1)).toBe("ganhou"); expect(l("Ambos marcam: não", "A", "B", 1, 1)).toBe("perdeu"); });
  it("resultado", () => { expect(l("A ou empate", "A", "B", 1, 1)).toBe("ganhou"); expect(l("Vitória B", "A", "B", 1, 1)).toBe("perdeu"); });
  it("mercado desconhecido fica pendente", () => { expect(l("Escanteios", "A", "B", 1, 1)).toBeNull(); });
});
