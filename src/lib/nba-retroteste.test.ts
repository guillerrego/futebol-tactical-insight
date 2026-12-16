import { describe, expect, it } from "bun:test";
import { preverTemporada, treinarModeloTemporada, type JogoHist } from "./nba-retroteste";

// Liga sintética: 10 times, cada um com ataque próprio; jogo seguido (cansaço) tira 6 pontos do total.
function liga(): JogoHist[] {
  const atq = [100, 104, 108, 112, 116, 106, 110, 114, 102, 118];
  const jogos: JogoHist[] = [];
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280 - 0.5) * 16;
  const ultimo = new Map<number, number>();
  for (let d = 0; d < 160; d++) for (let k = 0; k < 5; k++) {
    const c = (d + k * 2) % 10, f = (d * 3 + k * 2 + 1) % 10;
    if (c === f) continue;
    const t = Date.UTC(2026, 0, 1) + d * 86_400_000;
    const cansado = (ultimo.get(c) ?? -1e15) > t - 36 * 3600_000 ? 3 : 0;
    jogos.push({ id: `${d}-${k}`, hora: new Date(t).toISOString(), temporada: 2026, casa: String(c), fora: String(f), pc: atq[c]! + 2 - cansado + rnd(), pf: atq[f]! + rnd() });
    ultimo.set(c, t); ultimo.set(f, t);
  }
  return jogos;
}

describe("conta que aprende com as temporadas", () => {
  it("treina, mede nos jogos que não viu e prevê um jogo novo", () => {
    const jogos = liga();
    const m = treinarModeloTemporada(jogos)!;
    expect(m.jogos).toBeGreaterThan(100);
    expect(m.teste.erroModelo).toBeLessThanOrEqual(m.teste.erroBase + 0.5);
    const p = preverTemporada(m, jogos, "9", "0", "2026-07-01T00:00:00Z", 2026)!;
    expect(p.total).toBeGreaterThan(200); expect(p.total).toBeLessThan(240);
  });
  it("com poucos jogos não treina", () => {
    expect(treinarModeloTemporada(liga().slice(0, 50))).toBeNull();
  });
});
