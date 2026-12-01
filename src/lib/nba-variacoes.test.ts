import { describe, expect, it } from "vitest";
import { compararVariacoesNBA, frequenciaTotalNBA, melhorVariacaoNBA, palpitesVariacoesNBA } from "./nba-variacoes";
import { lerVariacoesTotalNBA99, type TotalNBA99 } from "./odds-99play-nba";
import { historicoNBA, type PartidaRecenteNBA } from "./nba-historico";
import type { JogoNBA } from "./nba";

const partidas: PartidaRecenteNBA[] = Array.from({ length: 16 }, (_, i) => ({ id: String(i), hora: "2026-11-01", adversario: "Rival", casa: true, feitos: 110 + i, sofridos: 110 }));
const h = historicoNBA(partidas.slice(0, 15), true, [], true);
const j: JogoNBA = { id: "a", hora: "2026-12-01T00:00:00Z", status: "Agendado", encerrado: false,
  casa: { nome: "Miami Heat", campanha: "8-7", campanhaLocal: "8-7", mediaPontos: 117, historico: h },
  fora: { nome: "Cleveland Cavaliers", campanha: "8-7", campanhaLocal: "8-7", mediaPontos: 117, historico: h } };
const totais: TotalNBA99[] = [{ eventoId: 7, casa: j.casa.nome, fora: j.fora.nome, linha: 227.5, mais: 1.9, menos: 1.9,
  variacoes: [{ linha: 200.5, mais: 1.3, menos: 3 }, { linha: 227, mais: 1.9, menos: 1.9 }, { linha: 227.5, mais: 1.9, menos: 1.9 }] }];
const agora = Date.parse("2026-11-30T15:00:00Z");

describe("variações de total NBA", () => {
  it("lê todas as linhas pareadas ativas, inteiras ou fracionadas", () => {
    const odds = [{ label: "Mais de 220", price: 1.9 }, { label: "Menos de 220", price: 1.8 },
      { label: "Mais de 219,5", price: 1.8 }, { label: "Menos de 219,5", price: 1.9 },
      { label: "Mais de 221,5", price: 2 }, { label: "Menos de 221,5", price: 1.7, status: 1 }];
    expect(lerVariacoesTotalNBA99({ id: 7, markets: [{ name: "Total  (incluindo Prorrogação)", odds }, { name: "Total de Assistências", odds }] })).toEqual([
      { linha: 219.5, mais: 1.8, menos: 1.9 }, { linha: 220, mais: 1.9, menos: 1.8 },
    ]);
  });
  it("compara só os últimos 15 jogos e separa igualdade de acerto", () => {
    expect(frequenciaTotalNBA(partidas, 227, "mais")).toEqual({ jogos: 15, acertos: 7, devolucoes: 1 });
    expect(frequenciaTotalNBA(partidas, 227, "menos")).toEqual({ jogos: 15, acertos: 7, devolucoes: 1 });
  });
  it("usa o corte de 70% sem arredondar e compara ambos os históricos", () => {
    const c = compararVariacoesNBA([j], totais.map((t) => ({ ...t, linha: 200.5 })), agora)[0];
    expect(c?.linhas).toHaveLength(2);
    expect(c?.linhas[0]?.elegivel).toBe(true);
    expect(c?.linhas[1]?.elegivel).toBe(false);
    expect(c?.linhas[0]?.casa).toEqual({ jogos: 15, acertos: 15, devolucoes: 0 });
    expect(c?.linhas[0]?.fora.jogos).toBe(15);
    expect(c?.linhas.every((l) => l.elegivel === (l.prob >= 70))).toBe(true);
  });
  it("inclui todas as linhas de −6 a +6 da principal, com os limites inclusivos", () => {
    const t = totais[0];
    if (!t) throw new Error("Total de teste ausente");
    const cotacoes = [{ ...t, linha: 220.5, variacoes: [214, 214.5, 215, 220.5, 226, 226.5, 227].map((linha) => ({ linha, mais: 1.9, menos: 1.9 })) }];
    const linhas = compararVariacoesNBA([j], cotacoes, agora)[0]?.linhas ?? [];
    expect([...new Set(linhas.map((l) => l.linha))]).toEqual([214.5, 215, 220.5, 226, 226.5]);
    expect(linhas).toHaveLength(10);
  });
  it("não conta devolução como vitória em nenhum lado da probabilidade", () => {
    const linhas = compararVariacoesNBA([j], totais, agora)[0]?.linhas ?? [];
    const inteira = linhas.filter((l) => l.linha === 227);
    expect(inteira.reduce((s, l) => s + l.prob, 0)).toBeLessThan(100);
  });
  it("não compara jogos iniciados, encerrados ou sem histórico suficiente", () => {
    expect(compararVariacoesNBA([j], totais, Date.parse(j.hora))).toEqual([]);
    expect(compararVariacoesNBA([{ ...j, encerrado: true }], totais, agora)).toEqual([]);
    expect(compararVariacoesNBA([{ ...j, fora: { ...j.fora, placar: 0 } }], totais, agora)).toEqual([]);
    expect(compararVariacoesNBA([{ ...j, casa: { ...j.casa, historico: historicoNBA([], true, [], true) } }], totais, agora)).toEqual([]);
  });
  it("registra uma só variação por jogo: a de maior chance entre as de 70%+, sem a principal", () => {
    const c = compararVariacoesNBA([j], [{ ...totais[0], eventoId: 7, casa: j.casa.nome, fora: j.fora.nome, linha: 200.5, mais: 1.9, menos: 1.9,
      variacoes: [194, 194.5, 200.5, 206.5, 207].map((linha) => ({ linha, mais: 1.9, menos: 1.9 })) }], agora);
    const elegiveis = (c[0]?.linhas ?? []).filter((l) => l.elegivel && l.linha !== 200.5);
    expect(elegiveis.length).toBeGreaterThan(1);
    const maior = Math.max(...elegiveis.map((l) => l.prob));
    const palpites = palpitesVariacoesNBA(c);
    expect(palpites).toHaveLength(1);
    expect(palpites[0]?.prob).toBe(maior);
    expect(melhorVariacaoNBA(c[0]!)?.prob).toBe(maior);
    expect(palpites.every((p) => p.tipo === "variacao" && p.prob >= 70 && p.id === j.id && p.hora === j.hora)).toBe(true);
    expect(palpitesVariacoesNBA(compararVariacoesNBA([j], totais, Date.parse(j.hora)))).toEqual([]);
  });
});