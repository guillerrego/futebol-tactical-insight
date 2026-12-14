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

/**
 * Odd da 99play de um mercado do panorama NBA a partir das linhas guardadas (fechamento `fecha99-nba`): total, pontos
 * de cada time, vencedor e handicap; jogador ("Nome · 20+ pontos") não tem odd na 99play e volta sem odd.
 */
export function oddMercadoNBA99(t: import("./odds-99play-nba").TotalNBA99, casa: string, fora: string, mercado: string,
  mesmoTime: (a: string, b: string) => boolean): number | undefined {
  const m = mercado.trim();
  const tot = m.match(/^(Mais|Menos) de ([\d.]+) pontos$/);
  if (tot) {
    const l = Number(tot[2]);
    const v = [{ linha: t.linha, mais: t.mais, menos: t.menos }, ...(t.variacoes ?? [])].find((x) => Math.abs(x.linha - l) < 1e-9);
    return v ? (tot[1] === "Mais" ? v.mais : v.menos) : undefined;
  }
  const tm = m.match(/^(.+): (Mais|Menos) de ([\d.]+) pontos$/);
  if (tm) {
    const l = Number(tm[3]);
    const lt = (t.times ?? []).find((x) => mesmoTime(x.nome, tm[1]!));
    const v = lt ? [{ linha: lt.linha, mais: lt.mais, menos: lt.menos }, ...(lt.variacoes ?? [])].find((x) => Math.abs(x.linha - l) < 1e-9) : undefined;
    return v ? (tm[2] === "Mais" ? v.mais : v.menos) : undefined;
  }
  const vit = m.match(/^Vitória (.+)$/);
  if (vit) return Object.entries(t.vencedor ?? {}).find(([n]) => mesmoTime(n, vit[1]!))?.[1];
  const h = m.match(/^Handicap (.+) ([+-]?[\d.]+)$/);
  if (h) return (t.handicaps ?? []).find((x) => mesmoTime(x.nome, h[1]!) && Math.abs(x.linha - Number(h[2])) < 1e-9)?.odd;
  void casa; void fora;
  return undefined;
}
