import { describe, expect, it } from "vitest";
import { programacaoValida, PRAZO_PROGRAMACAO_MS } from "./cache-programacao";
describe("programação futura", () => {
  it("não mantém uma programação antiga de amanhã indefinidamente", () => {
    expect(programacaoValida("2026-11-26", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS)).toBe(false);
    expect(programacaoValida("2026-11-26", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS - 1)).toBe(true);
  });
  it("preserva o cache de hoje e do histórico", () => {
    expect(programacaoValida("2026-11-25", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS)).toBe(true);
    expect(programacaoValida("2026-11-24", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS)).toBe(true);
  });
});