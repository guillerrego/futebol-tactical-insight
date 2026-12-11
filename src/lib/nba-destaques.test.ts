import { describe, expect, it } from "vitest";
import { destaquesDoJogoNBA, melhoresDestaquesNBA, sequenciaDoJogadorNBA } from "./nba-destaques";
import type { BoxscoreCompactoNBA, ContextoTimeNBA, JogadorTemporadaNBA, LinhaJogadorNBA, MercadoJogadorNBA } from "./nba-jogadores";

const hora = (i: number) => new Date(Date.UTC(2026, 10, 30 - i)).toISOString();
// 10 jogos do time "1", o mais recente é g0.
const box = new Map<string, BoxscoreCompactoNBA>(Array.from({ length: 10 }, (_, i) => [`g${i}`, { id: `g${i}`, hora: hora(i), times: { "1": [{ id: "x", nome: "X", linha: {} as LinhaJogadorNBA }] } }]));
const linha = (i: number, min = 34): LinhaJogadorNBA => ({ jogo: `g${i}`, hora: hora(i), min, pts: 25, reb: 6, ast: 5, tres: 2 });
const jogador = (id: string, jogos: LinhaJogadorNBA[]): JogadorTemporadaNBA => ({ id, nome: `J${id}`, timeId: "1", time: "Time", jogos });
const mercado = (jogadorId: string, estat: MercadoJogadorNBA["estat"], prob: number, extra: Partial<MercadoJogadorNBA> = {}): MercadoJogadorNBA => ({
  jogadorId, jogador: `J${jogadorId}`, time: "Time", estat, linha: 20, nome: `20+ ${estat === "pts" ? "pontos" : "rebotes"}`, prob,
  temporada: { acertos: 9, jogos: 10 }, ultimos: { acertos: 9, jogos: 10 }, media: 25, duvida: false, ajustes: [], setenta: {} as MercadoJogadorNBA["setenta"], ...extra,
});
const ctx = (over: Partial<ContextoTimeNBA> = {}): Record<string, ContextoTimeNBA> => ({ "1": { fator: { pts: 1.06, reb: 0.95, ast: 1, tres: 1, pr: 1, pa: 1, ra: 1, pra: 1 }, b2b: false, lavada: false, margem: 3, ...over } });
const todos = Array.from({ length: 10 }, (_, i) => linha(i));

describe("destaques dos jogadores da NBA", () => {
  it("pega o mercado em que o jogador mais se destaca e tira o que o adversário segura", () => {
    const r = destaquesDoJogoNBA([mercado("a", "pts", 84), mercado("a", "reb", 90)], { jogadores: [jogador("a", todos)], box, contexto: ctx() });
    expect(r).toHaveLength(1);
    expect(r[0]!.estat).toBe("pts");
    expect(r[0]!.nota).toBe(87);
    expect(r[0]!.motivos).toEqual(["34 min por jogo", "adversário cede +6% de pontos", "bateu 9/10 nos últimos jogos", "sem ausências recentes"]);
  });
  it("tira quem joga poucos minutos ou está com minutos em queda", () => {
    const poucos = Array.from({ length: 10 }, (_, i) => linha(i, 24));
    const queda = Array.from({ length: 10 }, (_, i) => linha(i, i < 3 ? 26 : 36));
    expect(destaquesDoJogoNBA([mercado("a", "pts", 90)], { jogadores: [jogador("a", poucos)], box, contexto: ctx() })).toEqual([]);
    expect(destaquesDoJogoNBA([mercado("a", "pts", 90)], { jogadores: [jogador("a", queda)], box, contexto: ctx() })).toEqual([]);
  });
  it("tira quem está voltando de ausência ou não jogou o último jogo", () => {
    const voltando = todos.filter((l) => !["g2", "g3"].includes(l.jogo)); // voltou há 2 jogos depois de 2 ausências
    const fora = todos.filter((l) => l.jogo !== "g0");
    expect(sequenciaDoJogadorNBA(jogador("a", voltando), box)).toEqual({ seguidos: 2, ausencias: 2 });
    expect(destaquesDoJogoNBA([mercado("a", "pts", 90)], { jogadores: [jogador("a", voltando)], box, contexto: ctx() })).toEqual([]);
    expect(destaquesDoJogoNBA([mercado("a", "pts", 90)], { jogadores: [jogador("a", fora)], box, contexto: ctx() })).toEqual([]);
  });
  it("tira dúvida, jogo seguido, lavada e acerto recente baixo", () => {
    const d = (m: MercadoJogadorNBA, c = ctx()) => destaquesDoJogoNBA([m], { jogadores: [jogador("a", todos)], box, contexto: c });
    expect(d(mercado("a", "pts", 90, { duvida: true }))).toEqual([]);
    expect(d(mercado("a", "pts", 90), ctx({ b2b: true }))).toEqual([]);
    expect(d(mercado("a", "pts", 90), ctx({ lavada: true }))).toEqual([]);
    expect(d(mercado("a", "pts", 90, { ultimos: { acertos: 7, jogos: 10 } }))).toEqual([]);
  });
  it("as melhores do dia: no máximo 2 por jogo e 6 no total", () => {
    const n = (nota: number) => ({ nota });
    const r = melhoresDestaquesNBA([{ jogo: "A", destaques: [n(95), n(94), n(93)] }, { jogo: "B", destaques: [n(90)] }]);
    expect(r.map((x) => [x.jogo, x.nota])).toEqual([["A", 95], ["A", 94], ["B", 90]]);
  });
});
