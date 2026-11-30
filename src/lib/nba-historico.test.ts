import { describe, expect, it } from "vitest";
import { AMOSTRA_NBA, historicoNBA, ultimosNBA, estatisticaAjustadaNBA, type EventoESPN, type PartidaRecenteNBA, type DesfalqueNBA } from "./nba-historico";
import { chanceCasa, totalPrevisto, type JogoNBA } from "./nba";

const evento = (dia: number): EventoESPN => ({ id: String(dia), date: `2026-11-${String(dia).padStart(2, "0")}T20:00:00Z`, competitions: [{ status: { type: { completed: true } }, competitors: [{ team: { id: "2" }, homeAway: "home", score: { value: 100 + dia } }, { team: { id: "3", displayName: "Rival" }, score: "90" }] }] });
const partida = (id: number, participantes?: string[]): PartidaRecenteNBA => ({ id: String(id), hora: "2026-11-01T20:00:00Z", adversario: "Rival", casa: id % 2 === 0, feitos: id < 3 ? 90 : 120, sofridos: 100, ...(participantes ? { participantes } : {}) });
const fora: DesfalqueNBA = { id: "astro", nome: "Astro", status: "Fora", confirmado: true, detalhe: "", data: "" };
describe("NBA: amostra de 10 e desfalques", () => {
  it("a amostra por equipe é de exatamente 10 jogos", () => {
    expect(AMOSTRA_NBA).toBe(10);
  });
  it("usa exatamente os últimos 10 jogos encerrados anteriores ao início, sem duplicatas", () => {
    const eventos = Array.from({ length: 29 }, (_, i) => evento(i + 1));
    const lista = ultimosNBA([...eventos, evento(28)], "2", "2026-11-29T20:00:00Z");
    expect(lista).toHaveLength(10); expect(lista[0]?.id).toBe("28"); expect(lista[9]?.id).toBe("19");
    expect(lista.some((p) => p.id === "29")).toBe(false);
    expect(lista[0]?.feitos).toBe(128);
  });
  it("não inclui jogos ainda abertos", () => {
    const e = evento(28); e.competitions = [{ status: { type: { completed: false } } }];
    expect(ultimosNBA([e], "2", "2026-11-29T20:00:00Z")).toHaveLength(0);
  });
  it("mostra a amostra real se a ESPN tiver menos de 10 jogos", () => {
    expect(ultimosNBA([evento(27), evento(28)], "2", "2026-11-29T20:00:00Z")).toHaveLength(2);
  });
  it("cruza os desfalques com jogos comprovadamente sem o jogador e altera as projeções", () => {
    const ps = Array.from({ length: 10 }, (_, i) => partida(i, i < 3 ? [] : ["astro"]));
    const h = historicoNBA(ps, true, [fora], true);
    expect(h.geral.jogos).toBe(10); expect(h.semDesfalques.jogos).toBe(3); expect(h.cruzamentoDisponivel).toBe(true);
    expect(h.geral.feitos).toBe(111); expect(estatisticaAjustadaNBA(h).feitos).toBeCloseTo(104.7);
    const base = historicoNBA(ps, true, [], true);
    const time = { nome: "X", campanha: "12-3", campanhaLocal: "", mediaPontos: 111, historico: base };
    const j: JogoNBA = { id: "1", hora: "", status: "", encerrado: false, casa: time, fora: time };
    const ajustado = { ...j, casa: { ...time, historico: h } };
    expect(totalPrevisto(ajustado)).toBeLessThan(totalPrevisto(j));
    expect(chanceCasa(ajustado)).toBeLessThan(chanceCasa(j));
  });
  it("não considera boletins ausentes como prova de ausência", () => {
    const h = historicoNBA(Array.from({ length: 10 }, (_, i) => partida(i)), true, [fora], true);
    expect(h.semDesfalques.jogos).toBe(0); expect(h.cruzamentoDisponivel).toBe(false);
    expect(estatisticaAjustadaNBA(h)).toEqual(h.geral);
  });
  it("não ajusta por jogadores em dúvida", () => {
    const h = historicoNBA(Array.from({ length: 10 }, (_, i) => partida(i, [])), true, [{ ...fora, confirmado: false }], true);
    expect(h.cruzamentoDisponivel).toBe(false); expect(estatisticaAjustadaNBA(h)).toEqual(h.geral);
  });
  it("exige três jogos comparáveis antes do ajuste por desfalque", () => {
    const h = historicoNBA([partida(0, []), partida(1, [])], true, [fora], true);
    expect(h.semDesfalques.jogos).toBe(2); expect(h.cruzamentoDisponivel).toBe(false);
  });
});
