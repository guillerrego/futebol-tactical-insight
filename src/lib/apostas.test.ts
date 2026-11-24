import { describe, it, expect } from "vitest";
import { UNIDADE_CENTAVOS, valorAposta, resultadoAposta, balançoApostas, apostaSchema } from "./apostas";
import type { Aposta } from "./apostas";

const aposta = (status: Aposta["status"]): Aposta => ({ id: "teste", user_id: "pessoa", fixture_id: 1, jogo: "A × B", mercado: "Mais de 0.5 gols", probabilidade: 85, unidades: 1, unidade_centavos: 2222, odd: 2, status, criado_em: "2026-11-24T00:00:00Z", pernas: null });
describe("controle de apostas", () => {
  it("uma unidade vale exatamente R$ 22,22", () => {
    expect(UNIDADE_CENTAVOS).toBe(2222);
    expect(valorAposta(1)).toBe(2222);
    expect(valorAposta(2)).toBe(4444);
    expect(valorAposta(0.5)).toBe(1111);
  });
  it("ganho líquido desconta o valor apostado", () => {
    expect(resultadoAposta(aposta("ganhou"))).toEqual({ valor: 2222, retorno: 4444, lucro: 2222 });
  });
  it("perda desconta toda a aposta", () => {
    expect(resultadoAposta(aposta("perdeu")).lucro).toBe(-2222);
  });
  it("anulada devolve o valor sem lucro", () => {
    expect(resultadoAposta(aposta("anulada"))).toEqual({ valor: 2222, retorno: 2222, lucro: 0 });
  });
  it("pendente não conta como perda", () => {
    expect(balançoApostas([aposta("pendente")])).toMatchObject({ lucro: 0, perdas: 0, pendente: 2222, quantidadePendente: 1 });
  });
  it("balanço soma ganhos e perdas separadamente", () => {
    expect(balançoApostas([aposta("ganhou"), aposta("perdeu"), aposta("pendente")])).toMatchObject({ ganhos: 2222, perdas: 2222, lucro: 0, apostado: 6666 });
  });
  it("rejeita aposta com valor ou cotação inválidos", () => {
    expect(apostaSchema.safeParse({ ...aposta("pendente"), unidades: 0 }).success).toBe(false);
    expect(apostaSchema.safeParse({ ...aposta("pendente"), odd: 1 }).success).toBe(false);
  });
});