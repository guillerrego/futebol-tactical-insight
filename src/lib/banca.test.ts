import { describe, expect, it } from "vitest";
import { resumoBanca } from "./banca";

const a = (status: "pendente" | "ganhou" | "perdeu" | "anulada", criado_em: string, odd = 2) => ({ criado_em, unidades: 1, unidade_centavos: 2500, odd, status });
const c = { bancaCentavos: 125000, pct: 2, limiteApostas: 4, inicio: "2026-12-01T00:00:00Z" };

describe("controle de banca", () => {
  it("aposta sugerida, banca atual e limite do dia", () => {
    const r = resumoBanca(c, [a("ganhou", "2026-12-10T15:00:00Z"), a("perdeu", "2026-11-20T15:00:00Z")], "2026-12-13T15:00:00Z");
    expect(r.bancaAtual).toBe(127500);
    expect(r.apostaSugerida).toBe(2550);
    expect(r.limiteDia).toBe(10000);
    expect(r.status).toBe("ok");
  });
  it("para quando a perda de hoje chega no limite", () => {
    const hoje = "2026-12-13T15:00:00Z";
    const xs = [a("perdeu", hoje), a("perdeu", hoje), a("perdeu", hoje), a("perdeu", hoje)];
    expect(resumoBanca(c, xs, hoje).status).toBe("parar");
    expect(resumoBanca(c, xs.slice(0, 3).concat(a("pendente", hoje)), hoje).status).toBe("perto");
  });
  it("hoje é pelo horário de Brasília", () => {
    // 01:00 UTC do dia 14 ainda é dia 13 em Brasília.
    expect(resumoBanca(c, [a("perdeu", "2026-12-14T01:00:00Z")], "2026-12-13T20:00:00Z").hoje.perda).toBe(2500);
  });
});
