import { describe, expect, it } from "vitest";
import {
  chanceJogadorNBA, compactarBoxscoreNBA, jogadoresDoTime, mercadosJogadoresNBA, LIMITE_JOGADOR_NBA,
  chavePalpiteJogadorNBA, conferirPalpiteJogadorNBA, palpitesJogadoresNBA, agruparPorJogoNBA, linhaSetentaPorCentoNBA, setentaPorMinutagemNBA, faixaMinutosNBA, contextoJogoNBA,
  type BoxscoreCompactoNBA, type LinhaJogadorNBA,
} from "./nba-jogadores";

const NOMES = ["MIN", "PTS", "FG", "3PT", "FT", "REB", "AST", "TO", "STL", "BLK", "OREB", "DREB", "PF", "+/-"];
const summary = {
  boxscore: { players: [
    { team: { id: "1" }, statistics: [{ names: NOMES, athletes: [
      { athlete: { id: "10", displayName: "Jalen Johnson" }, didNotPlay: false, stats: ["34", "18", "6-15", "2-4", "4-6", "11", "9", "4", "1", "1", "1", "10", "1", "+20"] },
      { athlete: { id: "11", displayName: "Reserva" }, didNotPlay: true, stats: [] },
      { athlete: { id: "12", displayName: "Zero Minutos" }, didNotPlay: false, stats: ["0", "0", "0-0", "0-0", "0-0", "0", "0", "0", "0", "0", "0", "0", "0", "0"] },
    ] }] },
    { team: { id: "2" }, statistics: [{ names: NOMES, athletes: [] }] },
  ] },
};

const linha = (jogo: string, pts: number, extra: Partial<LinhaJogadorNBA> = {}): LinhaJogadorNBA =>
  ({ jogo, hora: `2026-11-${jogo.padStart(2, "0")}T00:00:00Z`, min: 30, pts, reb: 5, ast: 4, tres: 2, ...extra });

describe("boxscore da ESPN", () => {
  it("lê minutos, pontos, rebotes, assistências e cestas de 3, sem quem não jogou", () => {
    const b = compactarBoxscoreNBA(summary, "99", "2026-11-20T00:00:00Z");
    expect(b.times["1"]).toEqual([{ id: "10", nome: "Jalen Johnson", linha: { jogo: "99", hora: "2026-11-20T00:00:00Z", min: 34, pts: 18, reb: 11, ast: 9, tres: 2, nota: 16.4 } }]);
    expect(b.times["2"]).toEqual([]);
  });
  it("aguenta resposta vazia ou inesperada", () => {
    expect(compactarBoxscoreNBA(null, "1", "").times).toEqual({});
    expect(compactarBoxscoreNBA({ boxscore: {} }, "1", "").times).toEqual({});
  });
});

describe("chance do jogador", () => {
  it("mistura temporada e últimos 10, sem chegar a 100% com poucos jogos", () => {
    const jogos = Array.from({ length: 20 }, (_, i) => linha(String(20 - i), 25));
    const c = chanceJogadorNBA(jogos, "pts", 20);
    expect(c.temporada).toEqual({ acertos: 20, jogos: 20 });
    expect(c.ultimos).toEqual({ acertos: 10, jogos: 10 });
    expect(c.prob).toBeLessThan(100);
    expect(c.prob).toBeGreaterThan(90);
  });
  it("forma recente ruim derruba a chance mesmo com boa temporada", () => {
    const jogos = [...Array.from({ length: 10 }, (_, i) => linha(String(30 - i), 8)), ...Array.from({ length: 20 }, (_, i) => linha(String(20 - i), 25))];
    expect(chanceJogadorNBA(jogos, "pts", 20).prob).toBeLessThan(LIMITE_JOGADOR_NBA);
  });
});

describe("mercados de jogadores", () => {
  const boxes: BoxscoreCompactoNBA[] = Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1), hora: `2026-11-${String(i + 1).padStart(2, "0")}T00:00:00Z`, times: {
    "1": [
      { id: "10", nome: "Titular", linha: linha(String(i + 1), 24, { reb: 9, ast: 3, tres: 3 }) },
      { id: "20", nome: "Lesionado", linha: linha(String(i + 1), 30) },
      { id: "30", nome: "Pouco tempo", linha: linha(String(i + 1), 12, { min: 10 }) },
    ],
  } }));
  const ultimos = { "1": ["12", "11", "10", "9", "8"] };
  const jogadores = jogadoresDoTime(boxes, "1", "Hawks");

  it("agrupa por jogador do jogo mais recente para o mais antigo", () => {
    expect(jogadores.find((j) => j.id === "10")?.jogos.map((l) => l.jogo).slice(0, 3)).toEqual(["12", "11", "10"]);
  });
  it("escolhe a linha mais alta acima do limite para cada estatística", () => {
    const m = mercadosJogadoresNBA(jogadores, [], ultimos);
    const titular = m.filter((x) => x.jogadorId === "10");
    expect(titular.find((x) => x.estat === "pts")?.linha).toBe(22);
    expect(titular.find((x) => x.estat === "tres")?.linha).toBe(3);
    expect(m.every((x) => x.prob >= LIMITE_JOGADOR_NBA)).toBe(true);
    expect(m.map((x) => x.prob)).toEqual([...m.map((x) => x.prob)].sort((a, b) => b - a));
  });
  it("compara com a linha de 70% da média e quantas vezes o jogador bateu", () => {
    expect(linhaSetentaPorCentoNBA(20)).toBe(14);
    expect(linhaSetentaPorCentoNBA(2.5)).toBe(2);
    expect(linhaSetentaPorCentoNBA(5)).toBe(4);
    expect(linhaSetentaPorCentoNBA(0.4)).toBe(1);
    const pts = mercadosJogadoresNBA(jogadores, [], ultimos).find((x) => x.jogadorId === "10" && x.estat === "pts");
    expect(pts?.setenta).toMatchObject({ linha: 17, minutos: 30, mediaAjustada: 24, temporada: { acertos: 12, jogos: 12 } });
    expect(pts?.setenta.prob).toBeGreaterThan(80);
  });
  it("cruza com a minutagem: papel menor agora baixa a linha e usa só jogos parecidos", () => {
    expect(faixaMinutosNBA(30)).toEqual([26, 35]);
    expect(faixaMinutosNBA(12)).toEqual([8, 16]);
    // 5 jogos recentes com 20 min (1 ponto/min) e 15 antigos com 36 min (1 ponto/min).
    const jogos = [...Array.from({ length: 5 }, (_, i) => linha(String(30 - i), 20, { min: 20 })), ...Array.from({ length: 15 }, (_, i) => linha(String(20 - i), 36, { min: 36 }))];
    const r = setentaPorMinutagemNBA(jogos, "pts");
    expect(r.minutos).toBe(20);
    expect(r.mediaAjustada).toBe(20);
    expect(r.linha).toBe(14);
    expect(r.faixa).toEqual([16, 24]);
    expect(r.amostraPequena).toBe(false);
    expect(r.temporada).toEqual({ acertos: 5, jogos: 5 });
  });
  it("com poucos jogos de minutagem parecida, usa a temporada toda e avisa", () => {
    const jogos = [...Array.from({ length: 3 }, (_, i) => linha(String(30 - i), 10, { min: 12 })), ...Array.from({ length: 15 }, (_, i) => linha(String(20 - i), 30, { min: 34 }))];
    const r = setentaPorMinutagemNBA(jogos, "pts");
    expect(r.amostraPequena).toBe(true);
    expect(r.temporada.jogos).toBe(18);
  });
  it("com limite de 70% a linha escolhida pode subir (odd maior)", () => {
    const de80 = mercadosJogadoresNBA(jogadores, [], ultimos).find((x) => x.jogadorId === "10" && x.estat === "pts");
    const de70 = mercadosJogadoresNBA(jogadores, [], ultimos, {}, 70).find((x) => x.jogadorId === "10" && x.estat === "pts");
    expect(de70!.linha).toBeGreaterThanOrEqual(de80!.linha);
    expect(de70!.prob).toBeGreaterThanOrEqual(70);
  });
  it("tira desfalques confirmados e quem joga pouco; marca dúvidas", () => {
    const m = mercadosJogadoresNBA(jogadores, [{ id: "20", confirmado: true }, { id: "10", confirmado: false }], ultimos);
    expect(m.some((x) => x.jogadorId === "20")).toBe(false);
    expect(m.some((x) => x.jogadorId === "30")).toBe(false);
    expect(m.filter((x) => x.jogadorId === "10").every((x) => x.duvida)).toBe(true);
  });
  it("exige jogos suficientes e presença nos últimos jogos do time", () => {
    expect(mercadosJogadoresNBA(jogadoresDoTime(boxes.slice(0, 5), "1", "Hawks"), [], ultimos)).toEqual([]);
    expect(mercadosJogadoresNBA(jogadores, [], { "1": ["99", "98", "97", "96", "95"] })).toEqual([]);
  });
});

describe("histórico dos jogadores", () => {
  const box = compactarBoxscoreNBA(summary, "99", "2026-11-20T00:00:00Z");
  const base = { id: "99", data: "2026-11-19", hora: "2026-11-20T00:00:00Z", jogo: "A @ B", jogadorId: "10", jogador: "Jalen Johnson", time: "Hawks", prob: 85 };
  it("confere pelo boxscore final", () => {
    expect(conferirPalpiteJogadorNBA({ ...base, estat: "pts", linha: 15, nome: "15+ pontos" }, box)).toMatchObject({ valor: 18, ok: true });
    expect(conferirPalpiteJogadorNBA({ ...base, estat: "ast", linha: 10, nome: "10+ assistências" }, box)).toMatchObject({ valor: 9, ok: false });
    expect(conferirPalpiteJogadorNBA({ ...base, estat: "tres", linha: 2, nome: "2+ cestas de 3" }, box)).toMatchObject({ valor: 2, ok: true });
  });
  it("jogador que não entrou em quadra é devolução", () => {
    const r = conferirPalpiteJogadorNBA({ ...base, jogadorId: "11", estat: "pts", linha: 10, nome: "10+ pontos" }, box);
    expect(r.devolucao).toBe(true);
    expect(r.ok).toBeUndefined();
  });
  it("monta os palpites com a data de Brasília e uma chave por jogador e estatística", () => {
    const m = { jogadorId: "10", jogador: "J", time: "Hawks", estat: "pts" as const, linha: 20, nome: "20+ pontos", prob: 88,
      temporada: { acertos: 1, jogos: 1 }, ultimos: { acertos: 1, jogos: 1 }, media: 20, duvida: false, ajustes: [],
      setenta: { linha: 14, prob: 88, temporada: { acertos: 1, jogos: 1 }, ultimos: { acertos: 1, jogos: 1 }, minutos: 30, mediaAjustada: 20, faixa: [26, 35] as [number, number], amostraPequena: false } };
    const [p] = palpitesJogadoresNBA([m, { ...m, linha: 25 }], { id: "7", hora: "2026-12-02T01:00:00Z", casa: "Casa", fora: "Fora" });
    expect(p).toMatchObject({ id: "7", data: "2026-12-01", jogo: "Fora @ Casa", linha: 20 });
    expect(chavePalpiteJogadorNBA(p!)).toBe("nba-jogador:7:10:pts");
  });
});

describe("contexto do jogo", () => {
  // Time "A" (casa) e "B" (fora). Cada boxscore tem um jogador por lado com o total do time.
  const box = (id: string, dia: number, a: [string, number], b: [string, number]): BoxscoreCompactoNBA => ({ id, hora: `2026-11-${String(dia).padStart(2, "0")}T00:00:00Z`, times: {
    [a[0]]: [{ id: `${a[0]}p`, nome: a[0], linha: { jogo: id, hora: "", min: 240, pts: a[1], reb: 44, ast: 25, tres: 12 } }],
    [b[0]]: [{ id: `${b[0]}p`, nome: b[0], linha: { jogo: id, hora: "", min: 240, pts: b[1], reb: 44, ast: 25, tres: 12 } }],
  } });
  // A vence por 20 todo jogo; B perde por 10 e cede muitos pontos (125).
  const boxA = Array.from({ length: 10 }, (_, i) => box(`a${i}`, i + 1, ["A", 120], [`X${i}`, 100]));
  const boxB = Array.from({ length: 10 }, (_, i) => box(`b${i}`, i + 1, ["B", 115], [`Y${i}`, 125]));

  it("adversário que cede mais pontos aumenta o fator, suavizado e limitado", () => {
    const c = contextoJogoNBA(boxA, boxB, "A", "B", "2026-11-20T00:00:00Z");
    expect(c["A"]?.fator.pts).toBeGreaterThan(1);
    expect(c["A"]?.fator.pts).toBeLessThanOrEqual(1.12);
    expect(c["B"]?.fator.pts).toBeLessThan(1);
    expect(c["A"]?.fator.reb).toBe(1);
  });
  it("detecta risco de lavada pela diferença de saldo e jogo seguido", () => {
    const c = contextoJogoNBA(boxA, boxB, "A", "B", "2026-11-10T20:00:00Z");
    expect(c["A"]?.margem).toBe(17.5); // (20 − (−10)) / 2 + 2,5
    expect(c["A"]?.lavada).toBe(true);
    expect(c["A"]?.b2b).toBe(true); // último jogo em 10/11 00:00, 20 h antes
    expect(contextoJogoNBA(boxA, boxB, "A", "B", "2026-11-13T00:00:00Z")["A"]?.b2b).toBe(false);
  });
  it("fator aplicado em cada jogo antigo muda a chance e aparece nos ajustes", () => {
    const jogos = Array.from({ length: 12 }, (_, i) => linha(String(i + 1), 19));
    expect(chanceJogadorNBA(jogos, "pts", 20).prob).toBeLessThan(20);
    expect(chanceJogadorNBA(jogos, "pts", 20, 1.06).prob).toBeGreaterThan(90);
    const boxes: BoxscoreCompactoNBA[] = jogos.map((l) => ({ id: l.jogo, hora: l.hora, times: { "1": [{ id: "10", nome: "T", linha: l }] } }));
    const js = jogadoresDoTime(boxes, "1", "Hawks");
    const ult = { "1": ["12", "11", "10", "9", "8"] };
    const fator = { pts: 1.06, reb: 1, ast: 1, tres: 1, pr: 1, pa: 1, ra: 1, pra: 1 };
    const com = mercadosJogadoresNBA(js, [], ult, { "1": { fator, b2b: false, lavada: false, margem: 0 } }).find((m) => m.estat === "pts");
    expect(com?.linha).toBe(20);
    expect(com?.ajustes.some((a) => a.includes("adversário cede +6%"))).toBe(true);
    const cansado = mercadosJogadoresNBA(js, [], ult, { "1": { fator, b2b: true, lavada: true, margem: 15 } }).find((m) => m.estat === "pts");
    expect(cansado?.linha).toBe(15); // 19 × 1,06 × 0,95 × 0,94 = 17,98: não chega a 18
    expect(cansado?.ajustes).toEqual(expect.arrayContaining(["jogo seguido", "risco de lavada (diferença esperada 15)"]));
  });
});

describe("histórico por jogo", () => {
  it("agrupa por jogo, em ordem crescente de data, com acertos e pendentes", () => {
    const b = { data: "", jogo: "", jogadorId: "1", jogador: "A", time: "T", estat: "pts" as const, linha: 10, nome: "10+ pontos", prob: 80 };
    const g = agruparPorJogoNBA([
      { ...b, id: "1", hora: "2026-11-28T00:00:00Z", jogo: "X @ Y", ok: true, valor: 12 },
      { ...b, id: "2", hora: "2026-11-30T00:00:00Z", jogo: "Z @ W" },
      { ...b, id: "1", hora: "2026-11-28T00:00:00Z", jogo: "X @ Y", jogadorId: "2", jogador: "B", ok: false, valor: 5 },
      { ...b, id: "1", hora: "2026-11-28T00:00:00Z", jogo: "X @ Y", jogadorId: "3", jogador: "C", devolucao: true },
    ]);
    expect(g.map((x) => x.id)).toEqual(["1", "2"]);
    expect(g[0]).toMatchObject({ jogo: "X @ Y", acertos: 1, conferidos: 2, pendentes: 0 });
    expect(g[1]).toMatchObject({ conferidos: 0, pendentes: 1 });
  });
  it("dentro do jogo, ordena por porcentagem decrescente", () => {
    const b = { id: "1", data: "", hora: "2026-11-28T00:00:00Z", jogo: "X @ Y", time: "T", estat: "pts" as const, linha: 10, nome: "10+ pontos" };
    const [g] = agruparPorJogoNBA([{ ...b, jogadorId: "1", jogador: "A", prob: 72 }, { ...b, jogadorId: "2", jogador: "B", prob: 91 }, { ...b, jogadorId: "3", jogador: "C", prob: 85 }]);
    expect(g?.palpites.map((p) => p.prob)).toEqual([91, 85, 72]);
  });
});

import { agruparPorDiaNBA, diaRodadaNBA } from "./nba-jogadores";
describe("histórico de jogadores por dia", () => {
  it("jogo depois da meia-noite fica na noite da rodada; dias do mais recente para o mais antigo", () => {
    expect(diaRodadaNBA("2026-12-06T03:30:00Z")).toBe("2026-12-05"); // 00:30 de Brasília
    expect(diaRodadaNBA("2026-12-06T23:00:00Z")).toBe("2026-12-06"); // 20:00 de Brasília
    const p = (id: string, hora: string, ok?: boolean) => ({ id, jogo: id, hora, jogadorId: id, jogador: id, time: "X", estat: "pts", linha: 10, nome: "10+ pontos", prob: 80, ...(ok === undefined ? {} : { ok, valor: 12 }) });
    const r = agruparPorDiaNBA([p("a", "2026-12-05T00:00:00Z", true), p("b", "2026-12-06T23:00:00Z"), p("c", "2026-12-05T01:00:00Z", false)] as never[]);
    expect(r.map((d) => d.dia)).toEqual(["2026-12-06", "2026-12-04"]);
    expect(r[1]).toMatchObject({ acertos: 1, conferidos: 2, taxa: 50 });
  });
});
