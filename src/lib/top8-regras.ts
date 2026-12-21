/**
 * Regras do "🏆 As 8 mais favoráveis" do futebol e da NBA (21/12/2026, pedido do usuário):
 * 1. odd mínima 1,15 e só palpite que vale a pena (chance real × odd > 1);
 * 2. no máximo 1 palpite por jogo;
 * 3. chance corrigida pelo que o tipo de mercado acerta de verdade (só para baixo, com 15+ conferidos).
 */
export const ODD_MIN_TOP8 = 1.15, MIN_CONFERIDOS_TOP8 = 15;

type Desempenho = { tipo: string; acerto: number; chanceMedia: number; resolvidos: number };

/** Chance depois de descontar o quanto o tipo de mercado vem acertando abaixo do que promete. */
export function chanceRealTop8(chance: number, d: Desempenho | undefined): number {
  if (!d || d.resolvidos < MIN_CONFERIDOS_TOP8 || d.chanceMedia <= 0) return chance;
  const fator = Math.min(1, d.acerto / d.chanceMedia);
  return Math.round(chance * fator * 10) / 10;
}

/** Candidatos que podem entrar: com odd, ela precisa ser ≥ 1,15 e dar valor pela chance real; sem odd, não dá para medir e fica de fora. */
export function filtrarCandidatosTop8<T extends { chance: number; odd?: number; oddEstimada?: boolean; tipo: string }>(cands: T[], porTipo: Map<string, Desempenho>): (T & { chanceReal: number; ev: number })[] {
  return cands.flatMap((c) => {
    // Odd estimada pela chance não é odd de casa: não dá para medir o valor.
    if (!c.odd || c.oddEstimada || c.odd < ODD_MIN_TOP8) return [];
    const chanceReal = chanceRealTop8(c.chance, porTipo.get(c.tipo));
    const ev = Math.round(((chanceReal / 100) * c.odd - 1) * 1000) / 10;
    return ev > 0 ? [{ ...c, chanceReal, ev }] : [];
  });
}

/** Mantém só o primeiro palpite de cada jogo, na ordem dada. */
export function umPorJogo<T extends { fixture: number }>(itens: T[]): T[] {
  const vistos = new Set<number>();
  return itens.filter((x) => (vistos.has(x.fixture) ? false : (vistos.add(x.fixture), true)));
}
