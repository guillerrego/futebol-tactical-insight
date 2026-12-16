import { describe, expect, it } from "bun:test";
import { compararCompleta, projecaoCompletaNBA, type PontuacaoTimeNBA, type ProjecaoJogoNBA } from "./nba-pontuacao";

const hora = "2026-12-16T01:00:00Z";
const time = (nome: string, historico: PontuacaoTimeNBA["historico"]): PontuacaoTimeNBA =>
  ({ id: nome, nome, sigla: nome.slice(0, 3), jogos: 20, media: 110, sofridos: 110, menor: null, maior: null, historico });
const proj = { pontosCasa: 111.25, pontosFora: 108.75, total: 220 } as ProjecaoJogoNBA;
const jogo = (a: string, c: boolean, f: number, s: number, diasAntes: number) => ({ a, c, f, s, h: new Date(Date.parse(hora) - diasAntes * 86_400_000).toISOString() });

describe("calculadora NBA · versão completa", () => {
  it("sem dados novos, só troca o bônus fixo de mando pelo desempenho em casa/fora (iguais à temporada → total igual)", () => {
    const casa = time("Cavaliers", [jogo("A", true, 110, 110, 3), jogo("B", true, 110, 110, 5), jogo("C", true, 110, 110, 7)]);
    const fora = time("Spurs", [jogo("D", false, 110, 110, 3), jogo("E", false, 110, 110, 5), jogo("F", false, 110, 110, 7)]);
    const r = projecaoCompletaNBA(proj, casa, fora, hora);
    expect(r.total).toBeCloseTo(220, 0);
  });
  it("cansaço: time que jogou ontem fora e joga fora de novo perde pontos", () => {
    const casa = time("Cavaliers", []);
    const fora = time("Spurs", [jogo("Hawks", false, 110, 110, 1)]);
    const r = projecaoCompletaNBA(proj, casa, fora, hora);
    expect(r.pontosFora).toBeLessThan(108.75);
    expect(r.ajustes.some((a) => a.nome === "Cansaço")).toBe(true);
  });
  it("confronto direto e movimento da linha puxam o total, com limite", () => {
    const casa = time("Cleveland Cavaliers", [jogo("San Antonio Spurs", true, 130, 130, 20)]);
    const fora = time("San Antonio Spurs", []);
    const r = projecaoCompletaNBA(proj, casa, fora, hora, { abertura: 220.5, atual: 230.5 });
    const conf = r.ajustes.find((a) => a.nome === "Confronto direto")!;
    const linha = r.ajustes.find((a) => a.nome === "Movimento da linha")!;
    expect(conf.pontos).toBeGreaterThan(0);
    expect(conf.pontos).toBeLessThanOrEqual(5);
    expect(linha.pontos).toBeCloseTo(5, 0);
  });
  it("comparação com a conta normal", () => {
    const c = compararCompleta([{ id: "1", data: "", hora, jogo: "", esperado: 220, desvio: 15, total: 230, completa: { esperado: 226, casa: 113, fora: 113, ajustes: [] } }]);
    expect(c.erroTotalNormalC).toBe(10); expect(c.erroTotalCompleta).toBe(4); expect(c.completaMaisPerto).toBe(1);
  });
});
