/**
 * Panorama NBA: múltipla dos 3 "Palpites mais coerentes" com odd total entre 1,85 e 2,00 (pedido do usuário em
 * 13/12/2026). O app escolhe a combinação de maior chance (chances multiplicadas) entre os mercados do jogo, um por
 * grupo (total do jogo, pontos de cada time, resultado/handicap, cada jogador); a IA só explica.
 */
export const ODD_MIN_PANORAMA_NBA = 1.85, ODD_MAX_PANORAMA_NBA = 2.0, PERNAS_PANORAMA_NBA = 3;
export type MercadoPanoramaNBA = { nome: string; prob: number; odd?: number; oddEstimada?: boolean; grupo: string };
export type MultiplaPanoramaNBA = { pernas: { mercado: string; chance: number; odd: number; oddEstimada?: boolean }[]; odd: number; chance: number };

export function multiplaPanoramaNBA(mercados: MercadoPanoramaNBA[]): MultiplaPanoramaNBA | null {
  const c = mercados.filter((m) => m.odd && m.odd > 1.01 && m.prob >= 55).sort((a, b) => b.prob - a.prob).slice(0, 40);
  let melhor: { idx: number[]; chance: number; odd: number } | null = null;
  for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) {
    if (c[a]!.grupo === c[b]!.grupo) continue;
    for (let d = b + 1; d < c.length; d++) {
      const x = [c[a]!, c[b]!, c[d]!];
      if (x[2]!.grupo === x[0]!.grupo || x[2]!.grupo === x[1]!.grupo) continue;
      const odd = x.reduce((o, m) => o * m.odd!, 1);
      if (odd < ODD_MIN_PANORAMA_NBA || odd > ODD_MAX_PANORAMA_NBA) continue;
      const chance = x.reduce((p, m) => p * m.prob / 100, 1);
      if (!melhor || chance > melhor.chance) melhor = { idx: [a, b, d], chance, odd };
    }
  }
  if (!melhor) return null;
  return { pernas: melhor.idx.map((i) => ({ mercado: c[i]!.nome, chance: c[i]!.prob, odd: c[i]!.odd!, ...(c[i]!.oddEstimada ? { oddEstimada: true } : {}) })),
    odd: Math.round(melhor.odd * 100) / 100, chance: Math.round(melhor.chance * 1000) / 10 };
}
