import { describe, expect, it } from "vitest";
import { chanceParNBA, conferirCombinadaNBA, melhorParNBA, montarCombinadaNBA, type ParCombinadoNBA } from "./nba-combinada";
import { jogadoresDoTime, type BoxscoreCompactoNBA, type MercadoJogadorNBA } from "./nba-jogadores";

// 12 jogos do time "1": nos jogos pares o astro faz 30 e o time 120; nos ímpares ele faz 18 e o time 100.
// O rival "2" sempre faz 105. Jogador e pontos do time andam juntos.
const boxes: BoxscoreCompactoNBA[] = Array.from({ length: 12 }, (_, i) => {
  const bom = i % 2 === 0;
  const jogo = String(i + 1);
  const hora = `2026-11-${String(i + 1).padStart(2, "0")}T00:00:00Z`;
  const l = (pts: number) => ({ jogo, hora, min: 34, pts, reb: 5, ast: 5, tres: 2 });
  return { id: jogo, hora, times: {
    "1": [{ id: "astro", nome: "Astro", linha: l(bom ? 30 : 18) }, { id: "resto", nome: "Resto", linha: l(bom ? 90 : 82) }],
    "2": [{ id: "rival", nome: "Rival", linha: l(105) }],
  } };
});
const box = new Map(boxes.map((b) => [b.id, b]));
const astro = jogadoresDoTime(boxes, "1", "Hawks").find((j) => j.id === "astro")!;
const merc = (linha: number, prob: number): MercadoJogadorNBA => ({ jogadorId: "astro", jogador: "Astro", time: "Hawks", estat: "pts", linha, nome: `${linha}+ pontos`, prob,
  temporada: { acertos: 0, jogos: 0 }, ultimos: { acertos: 0, jogos: 0 }, media: 24, duvida: false, ajustes: [],
  setenta: { linha: 17, prob: 90, temporada: { acertos: 0, jogos: 0 }, ultimos: { acertos: 0, jogos: 0 }, minutos: 34, mediaAjustada: 24, faixa: [29, 39], amostraPequena: false } });

describe("chance conjunta jogador + pontos", () => {
  it("conta as vezes em que as duas pernas bateram juntas (correlação real)", () => {
    const r = chanceParNBA(merc(25, 55), astro, 34, undefined, box, { tipo: "time", lado: "mais", linha: 110.5, odd: 1.8 });
    expect(r.amostra).toBe(12);
    // Bate junto nos 6 jogos bons: conjunta ≈ jogador ≈ time ≈ 50%, bem acima da independente (≈25%).
    expect(r.conjunta).toBeCloseTo(r.jogador, 0);
    expect(r.conjunta).toBeGreaterThan(r.independente + 15);
  });
  it("\"menos de\" com jogador de linha baixa: a chance conjunta medida decide", () => {
    // Jogador 15+ (bate sempre) e time menos de 125,5 (sempre): par seguro mesmo sendo "menos".
    const r = chanceParNBA(merc(15, 92), astro, 34, undefined, box, { tipo: "time", lado: "menos", linha: 125.5, odd: 1.4 });
    expect(r.pontos).toBeGreaterThan(90);
    expect(r.conjunta).toBeGreaterThan(90);
    // Jogador 25+ com time menos de 110,5: nunca bateram juntos (correlação negativa).
    const ruim = chanceParNBA(merc(25, 55), astro, 34, undefined, box, { tipo: "time", lado: "menos", linha: 110.5, odd: 1.9 });
    expect(ruim.conjunta).toBeLessThan(10);
  });
  it("total do jogo soma os dois times", () => {
    const r = chanceParNBA(merc(18, 92), astro, 34, undefined, box, { tipo: "total", lado: "mais", linha: 200.5, odd: 1.5 });
    expect(r.pontos).toBeGreaterThan(90); // 205 ou 225 sempre passam de 200,5
  });
});

describe("melhor par e múltipla combinada", () => {
  const jogo = { id: "J1", hora: new Date(Date.now() + 3600_000).toISOString(), casa: "Hawks", fora: "Nets" };
  it("só aceita perna de pontos com 70%+ sozinha e escolhe a maior chance conjunta", () => {
    const par = melhorParNBA(jogo, [{ m: merc(18, 92), j: astro, minRecentes: 34, ctx: undefined }],
      { "1": [{ tipo: "time", lado: "mais", linha: 110.5, odd: 1.85 }] }, [{ tipo: "total", lado: "mais", linha: 200.5, odd: 1.3 }], box);
    expect(par?.pernas[1]?.tipo).toBe("total"); // o time só passa de 110,5 em metade dos jogos
    expect(par?.odd).toBeCloseTo((par?.pernas[0]?.odd ?? 0) * 1.3, 2);
  });
  it("junta 3 pares se a chance total ficar em 30%+, senão 2, de jogos diferentes", () => {
    const par = (id: string, conjunta: number): ParCombinadoNBA => ({ eventoId: id, hora: new Date(Date.now() + 3600_000).toISOString(), jogo: id, pernas: [], conjunta, independente: conjunta - 5, amostra: 12, odd: 1.5 });
    expect(montarCombinadaNBA([par("a", 80), par("b", 75), par("c", 70), par("d", 60)], "d").pares.map((p) => p.eventoId).sort()).toEqual(["a", "b", "c"]);
    expect(montarCombinadaNBA([par("a", 65), par("b", 60), par("c", 55)], "d").pares).toHaveLength(2);
  });
  it("confere jogador, pontos do time e total pelo boxscore final", () => {
    const m = montarCombinadaNBA([{ eventoId: "1", hora: new Date(Date.now() + 3600_000).toISOString(), jogo: "x", conjunta: 80, independente: 70, amostra: 12, odd: 2,
      pernas: [
        { tipo: "jogador", jogadorId: "astro", jogador: "Astro", time: "Hawks", estat: "pts", linha: 25, nome: "Astro: 25+ pontos", prob: 85, odd: 1.1, oddEstimada: true },
        { tipo: "time", timeId: "1", time: "Hawks", linha: 110.5, nome: "Hawks: mais de 110,5", prob: 80, odd: 1.8, oddEstimada: false },
        { tipo: "total", lado: "mais", linha: 220.5, nome: "Total: mais de 220,5", prob: 75, odd: 1.9, oddEstimada: false },
        { tipo: "total", lado: "menos", linha: 240.5, nome: "Total: menos de 240,5", prob: 75, odd: 1.3, oddEstimada: false },
      ] }, { ...{ eventoId: "2", hora: new Date(Date.now() + 3600_000).toISOString(), jogo: "y", conjunta: 80, independente: 70, amostra: 12, odd: 2 }, pernas: [] }], "d");
    const r = conferirCombinadaNBA(m, box); // jogo "1": astro 30, time 120, total 225
    expect(r.pares[0]?.pernas.map((p) => [p.valor, p.ok])).toEqual([[30, true], [120, true], [225, true], [225, true]]);
    expect(conferirCombinadaNBA(m, new Map([["1", boxes[1]!]])).ok).toBe(false); // jogo ruim: 18 pontos
  });
});

describe("combinada com a calculadora", () => {
  const jogo = { id: "J1", hora: new Date(Date.now() + 3600_000).toISOString(), casa: "Hawks", fora: "Nets" };
  it("usa a chance da calculadora na perna de pontos e descarta abaixo de 70%", () => {
    const linhasTime = { "1": [{ tipo: "time" as const, lado: "mais" as const, linha: 110.5, odd: 1.85 }] };
    const total = [{ tipo: "total" as const, lado: "mais" as const, linha: 200.5, odd: 1.3 }];
    // A calculadora dá 80% para o time e 60% para o total: o total (que nos jogos batia sempre) sai.
    const par = melhorParNBA(jogo, [{ m: merc(18, 92), j: astro, minRecentes: 34, ctx: undefined }], linhasTime, total, box,
      (p) => (p.tipo === "time" ? 80 : 60));
    expect(par?.fonte).toBe("calculadora");
    expect(par?.pernas[1]?.tipo).toBe("time");
    expect(par?.pernas[1]?.prob).toBe(80);
    expect(par!.conjunta).toBeLessThanOrEqual(80);
    expect(melhorParNBA(jogo, [{ m: merc(18, 92), j: astro, minRecentes: 34, ctx: undefined }], linhasTime, total, box, () => 65)).toBeNull();
  });
});
