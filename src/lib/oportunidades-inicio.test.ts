import { describe, expect, it } from "vitest";
import { oportunidadesNoInicio, PRAZO_ANALISE_LOCAL_MS, type AnaliseSalva, type JogoInicio } from "./oportunidades-inicio";

const agora = Date.parse("2026-11-25T22:00:00Z");
const jogo: JogoInicio = { id: 1, casa: "Casa", fora: "Fora", status: "NS", hora: "2026-11-25T23:00:00Z", mercados: [{ nome: "Casa ou empate", prob: 75 }] };
const resposta: AnaliseSalva = { analise: { resumo: "Dados", mando: "Casa", perfilCasa: "Casa", perfilFora: "Fora", desfalques: "Dados", riscos: [], oportunidades: [{ nome: "Casa ou empate", motivo: "Mando e desempenho" }] }, mercados: jogo.mercados, geradaEm: new Date(agora).toISOString(), recebidaEm: agora };
describe("oportunidades da IA no início", () => {
  it("mostra análises de amanhã no início mesmo que a lista carregada seja só de hoje", () => {
    const amanha = { ...jogo, hora: "2026-11-26T20:00:00Z" };
    expect(oportunidadesNoInicio([], { 1: { ...resposta, jogo: amanha } }, agora)[0]?.jogo.hora).toBe("2026-11-26T20:00:00Z");
    expect(oportunidadesNoInicio([{ ...amanha, status: "FT" }], { 1: { ...resposta, jogo: amanha } }, agora)).toEqual([]);
  });
  it("mostra apenas oportunidades efetivamente recomendadas pela IA", () => {
    expect(oportunidadesNoInicio([jogo], {}, agora)).toEqual([]);
    expect(oportunidadesNoInicio([jogo], { 1: resposta }, agora)[0]?.motivo).toBe("Mando e desempenho");
  });
  it("mantém a faixa de odd 1,15 a 1,65 e o mínimo de 75%", () => {
    for (const prob of [74, 90]) {
      expect(oportunidadesNoInicio([{ ...jogo, mercados: [{ nome: "Casa ou empate", prob }] }], { 1: { ...resposta, mercados: [{ nome: "Casa ou empate", prob }] } }, agora)).toEqual([]);
    }
    expect(oportunidadesNoInicio([jogo], { 1: resposta }, agora)).toHaveLength(1);
  });
  it("retira oportunidades quando a partida começa ou deixa de ser pré-jogo", () => {
    expect(oportunidadesNoInicio([jogo], { 1: resposta }, Date.parse(jogo.hora))).toEqual([]);
    expect(oportunidadesNoInicio([{ ...jogo, status: "FT" }], { 1: resposta }, agora)).toEqual([]);
  });
  it("não reapresenta análises locais antigas ou probabilidades alteradas", () => {
    expect(oportunidadesNoInicio([jogo], { 1: { ...resposta, recebidaEm: agora - PRAZO_ANALISE_LOCAL_MS } }, agora)).toEqual([]);
    expect(oportunidadesNoInicio([{ ...jogo, mercados: [{ nome: "Casa ou empate", prob: 76 }] }], { 1: resposta }, agora)).toEqual([]);
  });
});