import { describe, expect, it } from "vitest";
import { cotacoesDupla, cotacoesSimples } from "./cotacoes";

const c = (id: number, resultado: string, prob: number, odd: number) => ({ id, eventoId: id, jogo: `J${id}`, resultado, prob, odd, ev: Math.round((prob / 100 * odd - 1) * 100) });

describe("cotações 1,45–1,65", () => {
  const cands = [
    c(1, "Vitória A", 74, 1.5), c(1, "Mais de 1.5 gols", 78, 1.55), c(2, "Vitória B", 71, 1.62),
    c(3, "Vitória C", 80, 1.8), c(4, "Empate", 60, 1.5),
    c(5, "Dupla chance", 88, 1.2), c(6, "Mais de 0.5 gols", 90, 1.25), c(7, "Vitória D", 85, 1.3), c(5, "Outro", 86, 1.22),
  ];
  it("jogo único: odd na faixa, chance alta, um por jogo, maior chance primeiro", () => {
    const s = cotacoesSimples(cands);
    expect(s.map((x) => [x.id, x.resultado])).toEqual([[1, "Mais de 1.5 gols"], [2, "Vitória B"]]);
  });
  it("dupla: dois jogos diferentes com odd total na faixa, maior chance conjunta", () => {
    const d = cotacoesDupla(cands);
    expect(d.length).toBeGreaterThan(0);
    for (const x of d) {
      expect(x.odd).toBeGreaterThanOrEqual(1.45);
      expect(x.odd).toBeLessThanOrEqual(1.65);
      expect(x.pernas[0].id).not.toBe(x.pernas[1].id);
    }
    expect(d[0]?.pernas.map((p) => p.id).sort()).toEqual([5, 6]); // 1,20 × 1,25 = 1,50 · 88% × 90%
    expect(d[0]?.prob).toBe(79.2);
    // não repete jogo entre duplas
    const ids = d.flatMap((x) => x.pernas.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
