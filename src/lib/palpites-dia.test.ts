import { describe, expect, it } from "vitest";
import { acertouFutebol, acertouNBA, candidatosFutebolDia, comConfronto, montarPalpitesDia, type CandidatoDia } from "./palpites-dia";
import { lerRespostaIA, cobrePerna, lerCoberturasIA } from "./palpites-dia";

const c = (fixture: number, chance: number, odd: number, esporte: "futebol" | "nba" = "futebol"): CandidatoDia =>
  ({ esporte, fixture, jogo: `J${fixture}`, hora: "2026-12-05T20:00:00Z", mercado: `M${fixture}-${odd}`, chance, odd, ev: Math.round((chance / 100 * odd - 1) * 100) });

describe("4 do dia", () => {
  it("2 simples e 2 múltiplas, odd 1,45–1,65, sem repetir jogo", () => {
    const cands = [c(1, 74, 1.5), c(2, 72, 1.55), c(3, 71, 1.6), c(4, 90, 1.2, "nba"), c(5, 88, 1.25), c(6, 86, 1.22, "nba"), c(7, 85, 1.24), c(8, 60, 1.5)];
    const r = montarPalpitesDia(cands);
    expect(r.map((p) => p.tipo)).toEqual(["simples", "simples", "multipla", "multipla"]);
    expect(r[0]!.pernas[0]!.fixture).toBe(1);
    expect(r[1]!.pernas[0]!.fixture).toBe(2);
    for (const p of r) { expect(p.odd).toBeGreaterThanOrEqual(1.45); expect(p.odd).toBeLessThanOrEqual(1.65); }
    const jogos = r.flatMap((p) => p.pernas.map((x) => x.fixture));
    expect(new Set(jogos).size).toBe(jogos.length);
    // 4 (90%) × 5 (88%) = 1,50 é a dupla de maior chance
    expect(r[2]!.pernas.map((x) => x.fixture).sort()).toEqual([4, 5]);
    expect(r[3]!.pernas.map((x) => x.fixture).sort()).toEqual([6, 7]);
  });
  it("completa só as vagas que faltam, sem trocar o que já saiu", () => {
    const ja = montarPalpitesDia([c(1, 74, 1.5)]);
    expect(ja).toHaveLength(1);
    const r = montarPalpitesDia([c(1, 80, 1.5), c(9, 73, 1.5)], ja);
    expect(r.filter((p) => p.tipo === "simples").map((p) => p.pernas[0]!.fixture)).toEqual([1, 9]);
  });
  it("sem EV+ ou fora da faixa não entra", () => {
    expect(montarPalpitesDia([c(1, 64, 1.5), c(2, 90, 1.7)])).toEqual([]);
  });
});

describe("confrontos diretos", () => {
  it("mistura com peso 25% × n/(n+5)", () => {
    expect(comConfronto(80, 5, 5)).toBe(82.5); // w = 0,125: 80 × 0,875 + 100 × 0,125
    expect(comConfronto(80, 0, 0)).toBe(80);
  });
  it("acerto de mercados nos placares", () => {
    expect(acertouFutebol("Flamengo: Mais de 0.5 gols", "Flamengo", "Palmeiras", 1, 0)).toBe(true);
    expect(acertouFutebol("Mais de 1.5 gols", "Flamengo", "Palmeiras", 1, 0)).toBe(false);
    expect(acertouNBA("Mais de 220.5 pontos", "Celtics", "Hawks", 115, 110)).toBe(true);
    expect(acertouNBA("Boston Celtics: menos de 112.5 pontos", "Boston Celtics", "Atlanta Hawks", 115, 110)).toBe(false);
  });
  it("candidato de futebol usa o confronto direto e a odd da 99play", () => {
    const jogos = [{ id: 10, hora: "2026-12-05T20:00:00Z", casa: "Flamengo", fora: "Palmeiras", percent: { casa: 50, empate: 25, fora: 25 },
      mercados: [{ nome: "Mais de 1.5 gols", prob: 78 }], confrontos: [{ data: "2025-01-01", gc: 2, gf: 1 }, { data: "2024-01-01", gc: 0, gf: 0 }] }];
    const odds = [{ eventoId: 1, casa: "Flamengo", fora: "Palmeiras", um: 2, empate: 3.3, dois: 3.6, mercados: { "Mais de 1.5 gols": 1.3 } }];
    const r = candidatosFutebolDia(jogos, odds, (p) => p, Date.parse("2026-12-05T10:00:00Z"));
    const m = r.find((x) => x.mercado === "Mais de 1.5 gols")!;
    expect(m.confronto).toBe("bateu 1/2 nos confrontos diretos");
    expect(m.odd).toBe(1.3);
  });
});

describe("NBA vencedor e handicap", () => {
  it("lê os mercados da 99play com tolerância", async () => {
    const { lerVencedorHandicap99 } = await import("./odds-99play-nba");
    const ev = { id: 1, competitors: [{ name: "Boston Celtics" }, { name: "Atlanta Hawks" }], markets: [
      { name: "Vencedor (incluindo prorrogação)", odds: [{ label: "Boston Celtics", price: 1.4 }, { label: "Atlanta Hawks", price: 3.0 }] },
      { name: "Handicap (incluindo prorrogação)", odds: [{ label: "Boston Celtics (-5,5)", price: 1.9 }, { label: "Atlanta Hawks (+5,5)", price: 1.9 }, { label: "Boston Celtics -2,5", price: 1.6 }] },
      { name: "1º Quarto - Vencedor", odds: [{ label: "Boston Celtics", price: 1.7 }, { label: "Atlanta Hawks", price: 2.1 }] },
    ] };
    const r = lerVencedorHandicap99(ev);
    expect(r.vencedor).toEqual({ "Boston Celtics": 1.4, "Atlanta Hawks": 3.0 });
    expect(r.handicaps).toEqual([{ nome: "Boston Celtics", linha: -5.5, odd: 1.9 }, { nome: "Atlanta Hawks", linha: 5.5, odd: 1.9 }, { nome: "Boston Celtics", linha: -2.5, odd: 1.6 }]);
  });
  it("confere handicap pelo boxscore", async () => {
    const { liquidarMercadoNBA } = await import("./nba-liquidacao");
    const l = (pts: number) => ({ jogo: "1", hora: "", min: 30, pts, reb: 0, ast: 0, tres: 0 });
    const box = { id: "1", hora: "", nomes: { "1": "Boston Celtics", "2": "Atlanta Hawks" }, times: { "1": [{ id: "a", nome: "A", linha: l(110) }], "2": [{ id: "b", nome: "B", linha: l(104) }] } };
    expect(liquidarMercadoNBA("Handicap Boston Celtics -5.5", box)).toBe("ganhou");
    expect(liquidarMercadoNBA("Handicap Atlanta Hawks +5.5", box)).toBe("perdeu");
    expect(liquidarMercadoNBA("Handicap Boston Celtics -6.5", box)).toBe("perdeu");
  });
});

describe("estatísticas do 4 do dia", () => {
  it("acerto, chance, odd média e lucro em unidades", async () => {
    const { resumoPalpitesDia } = await import("./palpites-dia");
    const r = resumoPalpitesDia([
      { tipo: "simples", odd: 1.5, chance: 72, resultado: "ganhou" },
      { tipo: "simples", odd: 1.6, chance: 70, resultado: "perdeu" },
      { tipo: "multipla", odd: 1.5, chance: 65, resultado: "ganhou" },
      { tipo: "multipla", odd: 1.5, chance: 65, resultado: null },
    ]);
    expect(r[0]).toEqual({ nome: "Geral", resolvidos: 3, ganhou: 2, acerto: 66.7, chanceMedia: 69, oddMedia: 1.53, lucro: 0, roi: 0 });
    expect(r[1]).toMatchObject({ nome: "Simples", ganhou: 1, resolvidos: 2, lucro: -0.5, roi: -25 });
    expect(r[2]).toMatchObject({ nome: "Múltiplas", ganhou: 1, resolvidos: 1, lucro: 0.5 });
  });
});

describe("apostas do 4 do dia", () => {
  it("reconhece simples e múltipla pelas seleções, em qualquer ordem", async () => {
    const { chaveAposta, chaveSelecoes } = await import("./palpites-dia");
    const palpite = chaveSelecoes([{ fixture: 5, mercado: "Mais de 1.5 gols" }, { fixture: 401000001, mercado: "Mais de 210.5 pontos" }]);
    expect(chaveAposta({ fixture_id: 0, mercado: "Múltipla", pernas: [{ fixture_id: 401000001, mercado: "Mais de 210.5 pontos" }, { fixture_id: 5, mercado: "Mais de 1.5 gols" }] })).toBe(palpite);
    expect(chaveAposta({ fixture_id: 5, mercado: "Mais de 1.5 gols", pernas: null })).toBe(chaveSelecoes([{ fixture: 5, mercado: "Mais de 1.5 gols" }]));
    expect(chaveAposta({ fixture_id: 0, mercado: "Múltipla", pernas: [{ fixture_id: 5, mercado: "Mais de 1.5 gols" }] })).not.toBe(palpite);
  });
});

describe("mercados difíceis de precificar", () => {
  it("separa os mais apostados dos que a casa erra mais", async () => {
    const { mercadoDificil } = await import("./palpites-dia");
    const f = (mercado: string) => mercadoDificil({ esporte: "futebol", mercado });
    expect(f("Vitória Flamengo")).toBe(false);
    expect(f("Mais de 2.5 gols")).toBe(false);
    expect(f("Flamengo ou empate")).toBe(false);
    expect(f("Cartões: Mais de 4.5")).toBe(false);
    expect(f("Escanteios: Mais de 9.5")).toBe(true);
    expect(f("1º tempo: Mais de 0.5 gols")).toBe(true);
    expect(f("Ambos marcam: sim")).toBe(true);
    expect(f("Flamengo marca 2+")).toBe(true);
    expect(f("Handicap Flamengo -1.5")).toBe(true);
    const n = (mercado: string, alternativa = false) => mercadoDificil({ esporte: "nba", mercado, alternativa });
    expect(n("Mais de 225.5 pontos")).toBe(false);
    expect(n("Mais de 219.5 pontos", true)).toBe(true);
    expect(n("Boston Celtics: mais de 112.5 pontos")).toBe(true);
    expect(n("Vitória Boston Celtics")).toBe(false);
  });
});

describe("odds acima de 2: mercados e múltipla de 3", () => {
  it("só escanteios, 1x2 e dupla chance, e só futebol", async () => {
    const { mercadoOddsAltas } = await import("./palpites-dia");
    const f = (mercado: string) => mercadoOddsAltas({ esporte: "futebol", mercado });
    expect([f("Escanteios: Mais de 9.5"), f("Vitória Flamengo"), f("Empate"), f("Flamengo ou empate"), f("Flamengo ou Bahia (sem empate)")]).toEqual([true, true, true, true, true]);
    expect([f("Mais de 2.5 gols"), f("Ambos marcam: sim"), f("Handicap Flamengo -1.5"), f("1º tempo: Mais de 0.5 gols")]).toEqual([false, false, false, false]);
    expect(mercadoOddsAltas({ esporte: "nba", mercado: "Vitória Boston Celtics" })).toBe(false);
    expect(mercadoOddsAltas({ esporte: "nba", mercado: "Mais de 219.5 pontos" })).toBe(false);
  });
  it("múltipla de 3: maior chance, um por jogo", async () => {
    const { multiplaDe3 } = await import("./palpites-dia");
    const x = (fixture: number, chance: number, odd = 2.1) => ({ fixture, chance, odd });
    const m = multiplaDe3([x(1, 50), x(1, 55), x(2, 48), x(3, 40), x(4, 45)])!;
    expect(m.pernas.map((p) => [p.fixture, p.chance])).toEqual([[1, 55], [2, 48], [4, 45]]);
    expect(m.odd).toBe(9.26);
    expect(m.chance).toBe(11.9);
    expect(multiplaDe3([x(1, 50), x(1, 40)])).toBeNull();
  });
});

describe("múltipla 2 escanteios + 1 dupla chance", () => {
  it("monta 2 de escanteios e 1 de dupla chance, cada uma de um jogo", async () => {
    const { multiplaEscanteios } = await import("./palpites-dia");
    const x = (fixture: number, mercado: string, chance: number, odd = 2.1) => ({ fixture, mercado, chance, odd });
    const m = multiplaEscanteios([x(1, "Vitória A", 60), x(2, "Escanteios: Mais de 9.5", 52), x(2, "Escanteios: Menos de 11.5", 55), x(3, "Escanteios: Mais de 8.5", 50), x(4, "B ou empate", 49), x(5, "Empate", 45)])!;
    expect(m.pernas.map((p) => p.mercado)).toEqual(["Escanteios: Menos de 11.5", "Escanteios: Mais de 8.5", "B ou empate"]);
    expect(m.completada).toBe(false);
  });
  it("sem dupla chance usa 1x2; faltando tipo, completa e avisa", async () => {
    const { multiplaEscanteios } = await import("./palpites-dia");
    const x = (fixture: number, mercado: string, chance: number) => ({ fixture, mercado, chance, odd: 2.2 });
    const a = multiplaEscanteios([x(1, "Escanteios: Mais de 9.5", 50), x(2, "Escanteios: Mais de 8.5", 48), x(3, "Vitória C", 44)])!;
    expect(a.pernas[2]!.mercado).toBe("Vitória C");
    const b = multiplaEscanteios([x(1, "Escanteios: Mais de 9.5", 50), x(2, "Vitória B", 47), x(3, "Empate", 44)])!;
    expect(b.completada).toBe(true);
    expect(b.pernas).toHaveLength(3);
  });
});

describe("palpite da IA (odds de 1,80 a 2,20)", () => {
  it("lê o JSON da IA e descarta ids inválidos", () => {
    const r = lerRespostaIA('Claro: {"itens":[{"id":1,"veredito":"aposto","chance":58,"motivo":"ok"},{"id":9,"veredito":"aposto","chance":50},{"id":2,"veredito":"talvez","chance":40}],"multipla":{"veredito":"passo","motivo":"arriscada"},"melhores":[1,7],"resumo":"r"}', 3);
    expect(r).toEqual({ itens: [{ id: 1, veredito: "aposto", chance: 58, motivo: "ok" }], multipla: { veredito: "passo", motivo: "arriscada" }, melhores: [1], resumo: "r" });
    expect(lerRespostaIA("sem json", 3)).toBeNull();
  });
});

describe("cobertura da múltipla (odds de 1,80 a 2,20)", () => {
  const perna = (mercado: string, fixture = 1) => ({ fixture, jogo: "Flamengo × Palmeiras", mercado });
  it("acha o mercado que ganha quando a perna perde", () => {
    expect(cobrePerna(perna("Flamengo ou empate"), perna("Vitória Palmeiras"))).toBe(true);
    expect(cobrePerna(perna("Vitória Flamengo"), perna("Palmeiras ou empate"))).toBe(true);
    expect(cobrePerna(perna("Vitória Flamengo"), perna("Vitória Palmeiras"))).toBe(false);
    expect(cobrePerna(perna("Empate"), perna("Flamengo ou Palmeiras (sem empate)"))).toBe(true);
    expect(cobrePerna(perna("Escanteios: Mais de 9.5"), perna("Escanteios: Menos de 9.5"))).toBe(true);
    expect(cobrePerna(perna("Escanteios: Mais de 9.5"), perna("Escanteios: Menos de 10.5"))).toBe(true);
    expect(cobrePerna(perna("Escanteios: Mais de 9.5"), perna("Escanteios: Menos de 8.5"))).toBe(false);
    expect(cobrePerna(perna("Escanteios: Mais de 9.5"), perna("Escanteios: Menos de 9.5", 2))).toBe(false);
  });
  it("lê as coberturas da IA só com pernas válidas e alguma que cobre", () => {
    const r = lerCoberturasIA('{"coberturas":[{"pernas":[1,4],"motivo":"a"},{"pernas":[4,5],"motivo":"sem cobrir"},{"pernas":[2,99,3],"motivo":"b"},{"pernas":[4,1]}]}', 5, (id) => id <= 2);
    expect(r).toEqual([{ pernas: [1, 4], motivo: "a" }, { pernas: [2, 3], motivo: "b" }]);
  });
});

import { multiplaNaFaixa } from "./palpites-dia";
describe("múltipla odd 3 a 5", () => {
  it("odd entre 3 e 5, um palpite por jogo, maior chance", () => {
    const c = (fixture: number, odd: number, chance: number) => ({ fixture, odd, chance });
    const m = multiplaNaFaixa([c(1, 1.5, 75), c(1, 1.9, 60), c(2, 1.6, 72), c(3, 1.45, 78), c(4, 2.1, 55), c(5, 1.3, 85)])!;
    expect(m.odd).toBeGreaterThanOrEqual(3);
    expect(m.odd).toBeLessThanOrEqual(5);
    expect(new Set(m.pernas.map((p) => p.fixture)).size).toBe(m.pernas.length);
    expect(m.chance).toBeCloseTo(m.pernas.reduce((s, p) => s * p.chance / 100, 1) * 100, 0);
  });
  it("sem combinação na faixa", () => {
    expect(multiplaNaFaixa([{ fixture: 1, odd: 1.2, chance: 90 }, { fixture: 2, odd: 1.2, chance: 90 }])).toBeNull();
  });
});

import { lerEscolhaIA } from "./palpites-dia";
describe("palpites da IA do dia", () => {
  it("lê os ids válidos, sem repetir, no máximo 10", () => {
    const r = lerEscolhaIA('ok {"palpites":[{"id":2,"confianca":"alta","motivo":"a"},{"id":2},{"id":99},{"id":3,"confianca":"x"}],"resumo":"r"}', 5)!;
    expect(r.palpites).toEqual([{ id: 2, confianca: "alta", motivo: "a" }, { id: 3, confianca: "media", motivo: "" }]);
    expect(lerEscolhaIA("nada", 5)).toBeNull();
  });
});

describe("filtros extras das Certeiras", () => {
  it("pausa tipo que acerta bem menos do que promete e corta o que a Pinnacle contradiz", async () => {
    const { mercadosPausados, filtrarCertas, tipoCerteira } = await import("./palpites-dia");
    const tipo = (m: string) => (m.startsWith("Escanteios") ? "Escanteios" : "Gols do jogo");
    const hist = [
      ...Array.from({ length: 20 }, (_, i) => ({ esporte: "futebol" as const, mercado: "Escanteios: Mais de 8.5", chance: 78, resultado: (i < 11 ? "ganhou" : "perdeu") as "ganhou" | "perdeu" })),
      ...Array.from({ length: 20 }, (_, i) => ({ esporte: "futebol" as const, mercado: "Mais de 1.5 gols", chance: 78, resultado: (i < 15 ? "ganhou" : "perdeu") as "ganhou" | "perdeu" })),
    ];
    const p = mercadosPausados(hist, tipo);
    expect(p.map((x) => x.tipo)).toEqual(["Escanteios"]);
    const c = (mercado: string, chance: number) => ({ esporte: "futebol" as const, fixture: 1, jogo: "A × B", hora: "", mercado, chance, odd: 1.5, ev: 10 });
    const r = filtrarCertas([c("Escanteios: Mais de 8.5", 80), c("Mais de 1.5 gols", 80), c("Mais de 2.5 gols", 75)], new Set(["Escanteios"]),
      new Map([["futebol:1:Mais de 1.5 gols", 74], ["futebol:1:Mais de 2.5 gols", 60]]), tipo);
    expect(r.map((x) => [x.mercado, x.pinnacle])).toEqual([["Mais de 1.5 gols", 74]]);
    expect(tipoCerteira({ esporte: "nba", mercado: "Lakers: mais de 110.5 pontos" }, tipo)).toBe("NBA: pontos do time");
    expect(tipoCerteira({ esporte: "nba", mercado: "Mais de 224.5 pontos" }, tipo)).toBe("NBA: total do jogo");
  });
});

describe("desempenho por tipo de mercado", () => {
  it("acerto, chance e ROI por tipo; jogador NBA no próprio grupo", async () => {
    const { desempenhoPorTipo } = await import("./palpites-dia");
    const tipo = (m: string) => (m.startsWith("Escanteios") ? "Escanteios" : "Gols do jogo");
    const r = desempenhoPorTipo([
      { esporte: "futebol", mercado: "Mais de 1.5 gols", chance: 80, odd: 1.3, resultado: "ganhou" },
      { esporte: "futebol", mercado: "Mais de 1.5 gols", chance: 80, odd: 1.3, resultado: "perdeu" },
      { esporte: "nba", mercado: "Fulano · 20+ pontos", chance: 82, resultado: "ganhou" },
      { esporte: "nba", mercado: "Fulano · 20+ pontos", chance: 82, resultado: null },
    ], tipo);
    const g = r.find((x) => x.tipo === "Gols do jogo")!;
    expect([g.resolvidos, g.acerto, g.chanceMedia, g.roi]).toEqual([2, 50, 80, -35]);
    expect(r.find((x) => x.tipo === "NBA: jogadores")?.resolvidos).toBe(1);
  });
});
