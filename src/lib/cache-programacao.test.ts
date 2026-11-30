import { describe, expect, it } from "vitest";
import { programacaoValida, PRAZO_PROGRAMACAO_MS } from "./cache-programacao";
describe("programação futura", () => {
  it("não mantém uma programação antiga de amanhã indefinidamente", () => {
    expect(programacaoValida("2026-11-26", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS)).toBe(false);
    expect(programacaoValida("2026-11-26", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS - 1)).toBe(true);
  });
  it("renova a lista de hoje depois do prazo, para pegar odds e desfalques novos", () => {
    expect(programacaoValida("2026-11-25", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS)).toBe(false);
    expect(programacaoValida("2026-11-25", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS - 1)).toBe(true);
  });
  it("preserva o cache do histórico", () => {
    expect(programacaoValida("2026-11-24", "2026-11-25", 0, PRAZO_PROGRAMACAO_MS)).toBe(true);
  });
});
import { dataPermitidaNaFonte } from "./cache-programacao";
describe("janela de datas da fonte", () => {
  it("permite até 7 dias à frente e 30 para trás, bloqueia fora", () => {
    expect(dataPermitidaNaFonte("2026-12-03", "2026-11-26")).toBe(true);
    expect(dataPermitidaNaFonte("2026-12-04", "2026-11-26")).toBe(false);
    expect(dataPermitidaNaFonte("2026-10-27", "2026-11-26")).toBe(true);
    expect(dataPermitidaNaFonte("2026-10-26", "2026-11-26")).toBe(false);
  });
});
