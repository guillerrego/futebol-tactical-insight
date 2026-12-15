import { describe, expect, it } from "vitest";
import { compararVersoesCalculadora, faseRecenteNBA, projecaoRecenteNBA, type PontuacaoTimeNBA, type ProjecaoJogoNBA } from "./nba-pontuacao";

const partida = (feitos: number, sofridos: number) => ({ id: String(Math.random()), hora: "2026-12-01T00:00:00Z", adversario: "X", casa: true, feitos, sofridos });

describe("NBA: fase recente (teste A/B)", () => {
  it("pesa mais os jogos novos e limita jogo fora da curva", () => {
    // 10 jogos recentes de 120 e 20 antigos de 110: a fase fica acima da temporada, mas abaixo de 120.
    const ps = [...Array(10).fill(0).map(() => partida(120, 110)), ...Array(20).fill(0).map(() => partida(110, 110))];
    const f = faseRecenteNBA(ps)!;
    expect(f.feitos).toBeGreaterThan(115);
    expect(f.feitos).toBeLessThanOrEqual(120);
    expect(faseRecenteNBA(ps.slice(0, 4))).toBeNull();
  });
  it("puxa no máximo 3,5% por lado (35% de ±10%) e tira os desfalques depois", () => {
    const time = (media: number, sofridos: number, rf: number, rs: number) => ({ id: "1", nome: "T", sigla: "T", jogos: 20, media, sofridos, menor: null, maior: null, recente: { feitos: rf, sofridos: rs, jogos: 10 } }) as PontuacaoTimeNBA;
    const p = { pontosCasa: 110, pontosFora: 100, perdaCasa: 0, perdaFora: 0 } as ProjecaoJogoNBA;
    const r = projecaoRecenteNBA(p, time(110, 110, 150, 110), time(110, 110, 110, 110))!;
    expect(r.pontosCasa).toBeCloseTo(110 * 1.035, 0);
    expect(r.pontosFora).toBe(100);
  });
  it("compara o erro das duas versões só nos jogos que têm as duas", () => {
    const c = compararVersoesCalculadora([
      { id: "1", data: "", hora: "", jogo: "", esperado: 220, desvio: 18, total: 230, recente: { esperado: 226, casa: 113, fora: 113 }, pontosCasa: 110, pontosFora: 110, pontosFinais: { casa: 115, fora: 115 } },
      { id: "2", data: "", hora: "", jogo: "", esperado: 220, desvio: 18, total: 230 },
    ]);
    expect(c).toMatchObject({ jogos: 1, erroTotalNormal: 10, erroTotalRecente: 4, recenteMaisPerto: 1, jogosTimes: 1, erroTimeNormal: 5, erroTimeRecente: 2 });
  });
});
