import { describe, expect, it } from "bun:test";
import { preverFutebol, resultadoPorGols, treinarModeloFutebol, type JogoFut } from "./modelo-futebol";

// Liga sintética: 12 times com forças diferentes, mando vale gol.
function liga(): JogoFut[] {
  const forca = [0.6, 0.8, 1, 1.2, 1.4, 0.9, 1.1, 1.3, 0.7, 1.5, 1, 1.2];
  let seed = 11; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const pois = (l: number) => { let k = 0, p = Math.exp(-l), s = p; const u = rnd(); while (u > s && k < 10) { k++; p *= l / k; s += p; } return k; };
  const jogos: JogoFut[] = []; let fx = 1;
  for (let d = 0; d < 120; d++) for (let k = 0; k < 6; k++) {
    const c = (d + 2 * k) % 12, f = (d * 5 + 2 * k + 1) % 12;
    if (c === f) continue;
    jogos.push({ fx: fx++, data: new Date(Date.UTC(2026, 0, 1) + d * 86_400_000).toISOString().slice(0, 10), liga: "L", c, f, gc: pois(1.5 * forca[c]! / forca[f]!), gf: pois(1.1 * forca[f]! / forca[c]!) });
  }
  return jogos;
}
describe("conta que aprende do futebol", () => {
  it("1x2 pela matriz soma 1", () => { const r = resultadoPorGols(1.5, 1.1); expect(r.casa + r.empate + r.fora).toBeCloseTo(1, 5); expect(r.casa).toBeGreaterThan(r.fora); });
  it("treina, bate a média da liga nos jogos que não viu e prevê o favorito", () => {
    const jogos = liga(); const m = treinarModeloFutebol(jogos)!;
    expect(m.teste.brierModelo).toBeLessThan(m.teste.brierLiga);
    const p = preverFutebol(m, jogos, 9, 0, "L", "2026-06-01")!;
    expect(p.casa).toBeGreaterThan(0.6);
  });
});

describe("times de divisões diferentes", () => {
  it("não prevê quando os dois não jogaram 3+ vezes numa mesma liga", () => {
    const base = liga(); const m = treinarModeloFutebol(base)!;
    const outra: JogoFut[] = Array.from({ length: 8 }, (_, i) => ({ fx: 90000 + i, data: `2026-0${(i % 5) + 1}-1${i}`, liga: "Quarta divisão", c: 100 + (i % 2), f: 102 + (i % 2), gc: 2, gf: 1 }));
    expect(preverFutebol(m, [...base, ...outra], 100, 0, "Copa", "2026-06-01")).toBeNull();
  });
});

import { compararResultados } from "./modelo-futebol";
describe("1x2 conta que aprende × fonte", () => {
  it("mede erro e acerto do favorito; fonte sem previsão fica de fora", () => {
    const r = compararResultados([
      { jogo: "A", data: "", placar: "2 × 0", modelo: { casa: 60, empate: 25, fora: 15 }, fonte: { casa: 10, empate: 45, fora: 45 } },
      { jogo: "B", data: "", placar: "1 × 1", modelo: { casa: 40, empate: 30, fora: 30 }, fonte: { casa: 0, empate: 0, fora: 0 } },
    ]);
    expect(r.jogos).toBe(2); expect(r.comFonte).toBe(1);
    expect(r.modeloNosComFonte.brier!).toBeLessThan(r.fonte.brier!);
    expect(r.modelo.acertoFavorito).toBe(50);
  });
});
