import { describe, expect, it } from "vitest";
import { lerPontosTimes99, lerTotalNBA99, oportunidadesPontosTimeNBA, oportunidadesTotalNBA } from "./odds-99play-nba";
import type { JogoNBA } from "./nba";

const ev = { id: 7, competitors: [{ name: "Cleveland Cavaliers" }, { name: "Miami Heat" }], markets: [{ name: "Total  (incluindo Prorrogação)", odds: [{ label: "Mais de 240,5", price: 1.9, status: 0 }, { label: "Menos de 240,5", price: 1.83, status: 0 }] }] };
const time = (nome: string, mediaPontos: number) => ({ nome, campanha: "5-5", campanhaLocal: "3-2", mediaPontos });
const jogo = (media: number): JogoNBA => ({ id: "1", hora: "", status: "", encerrado: false, casa: time("Cleveland Cavaliers", media), fora: time("Miami Heat", media) });

describe("total de pontos NBA da 99play", () => {
  it("lê a linha principal", () => expect(lerTotalNBA99(ev)).toEqual({ eventoId: 7, casa: "Cleveland Cavaliers", fora: "Miami Heat", linha: 240.5, mais: 1.9, menos: 1.83 }));
  it("mostra só jogos com 70% ou mais", () => {
    const t = [lerTotalNBA99(ev)!];
    expect(oportunidadesTotalNBA([jogo(120)], t)).toEqual([]); // previsto 240: ~49%
    const [o] = oportunidadesTotalNBA([jogo(130)], t); // previsto 260: ~86% mais
    expect(o?.resultado).toBe("Mais de 240.5 pontos");
    expect(o!.prob).toBeGreaterThanOrEqual(70);
    expect(oportunidadesTotalNBA([jogo(105)], t)[0]?.resultado).toBe("Menos de 240.5 pontos");
  });
});

describe("pontos de cada time NBA da 99play", () => {
  const det = { ...ev, markets: [{ name: "Miami Heat Pontos Totais (incluindo Prorrogação)", odds: [{ label: "Mais de 110,5", price: 1.5 }, { label: "Menos de 110,5", price: 2.4 }, { label: "Mais de 112,5", price: 1.85 }, { label: "Menos de 112,5", price: 1.88 }] }] };
  it("escolhe a linha mais equilibrada e guarda todas as linhas do time", () => {
    const [t] = lerPontosTimes99(det);
    expect(t).toMatchObject({ nome: "Miami Heat", linha: 112.5, mais: 1.85, menos: 1.88 });
    expect(t?.variacoes?.some((v) => v.linha === 112.5 && v.mais === 1.85)).toBe(true);
    expect(t?.variacoes?.map((v) => v.linha)).toEqual([...(t?.variacoes ?? []).map((v) => v.linha)].sort((a, b) => a - b));
  });
  it("mostra só times com 70% ou mais", () => {
    const t = [{ ...lerTotalNBA99(ev)!, times: lerPontosTimes99(det) }];
    expect(oportunidadesPontosTimeNBA([jogo(113)], t)).toEqual([]);
    const [o] = oportunidadesPontosTimeNBA([jogo(125)], t);
    expect(o?.resultado).toBe("Miami Heat: mais de 112.5 pontos");
    expect(o!.prob).toBeGreaterThanOrEqual(70);
  });
});
