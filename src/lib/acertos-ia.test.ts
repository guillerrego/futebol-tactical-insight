import { describe, expect, it } from "vitest";
import { palpitesEnviadosIA, resumoAcertosIA } from "./acertos-ia";
import type { AnaliseSalva } from "./oportunidades-inicio";

const hora = "2026-11-26T18:00:00Z";
const antes = Date.parse("2026-11-26T16:00:00Z");
const analise: AnaliseSalva = {
  geradaEm: new Date(antes).toISOString(), recebidaEm: antes,
  jogo: { id: 1, casa: "A", fora: "B", hora, status: "NS", mercados: [] },
  mercados: [{ nome: "A ou empate", prob: 80 }, { nome: "Menos de 3.5 gols", prob: 86 }, { nome: "Ambos marcam: não", prob: 79 }, { nome: "Handicap B +1.5", prob: 81 }],
  analise: { resumo: "", mando: "", perfilCasa: "", perfilFora: "", desfalques: "", riscos: [], oportunidades: [{ nome: "A ou empate", motivo: "" }] },
};
const placares = [{ fixture_id: 1, gols_casa: 1, gols_fora: 0, liga: "Liga" }];
describe("estatísticas somente dos palpites enviados pela IA", () => {
  it("não contabiliza os demais mercados, mesmo com probabilidade alta", () => {
    expect(palpitesEnviadosIA({ 1: analise })[0]?.palpites).toEqual([{ nome: "A ou empate", prob: 80 }]);
    expect(resumoAcertosIA({ 1: analise }, placares, Date.parse(hora) + 7200000)).toMatchObject({ total: 1, acertos: 1, taxa: 100, pendentes: 0 });
  });
  it("não conta análise sem oportunidade enviada nem nomes sem probabilidade salva", () => {
    const vazia = { ...analise, analise: { ...analise.analise, oportunidades: [{ nome: "Inventado", motivo: "" }] } };
    expect(resumoAcertosIA({ 1: vazia }, placares, Date.parse(hora) + 7200000).total).toBe(0);
    expect(palpitesEnviadosIA({ 1: { ...analise, analise: { ...analise.analise, oportunidades: [] } } })).toEqual([]);
  });
  it("conta cada oportunidade apenas uma vez", () => {
    expect(palpitesEnviadosIA({ 1: { ...analise, mercados: [...analise.mercados, ...analise.mercados] } })[0]?.palpites).toHaveLength(1);
  });
  it("não liquida antes de duas horas, mesmo com placar final salvo", () => {
    expect(resumoAcertosIA({ 1: analise }, placares, Date.parse(hora) + 7199999)).toMatchObject({ total: 0, pendentes: 1 });
  });
  it("exclui análises recebidas após o início e jogos anteriores ao reinício", () => {
    expect(palpitesEnviadosIA({ 1: { ...analise, recebidaEm: Date.parse(hora) } })).toEqual([]);
    expect(palpitesEnviadosIA({ 1: { ...analise, jogo: { id: 1, casa: "A", fora: "B", hora: "2026-11-25T18:00:00Z", status: "NS", mercados: [] }, recebidaEm: antes - 86400000, geradaEm: new Date(antes - 86400000).toISOString() } })).toEqual([]);
  });
  it("confere gols, ambos marcam e handicap selecionados pela IA", () => {
    const enviada = { ...analise, analise: { ...analise.analise, oportunidades: analise.mercados.map((m) => ({ nome: m.nome, motivo: "" })) } };
    expect(resumoAcertosIA({ 1: enviada }, placares, Date.parse(hora) + 7200000)).toMatchObject({ total: 4, acertos: 4, taxa: 100 });
    expect(resumoAcertosIA({ 1: enviada }, [{ ...placares[0], fixture_id: 1, gols_casa: 0, gols_fora: 4, liga: "Liga" }], Date.parse(hora) + 7200000)).toMatchObject({ total: 4, acertos: 2, taxa: 50 });
  });
});