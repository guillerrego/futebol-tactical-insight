export type Odd = { odd: number; casa: string };
export type MelhoresOdds = { casa: Odd | null; empate: Odd | null; fora: Odd | null };

/** Melhor odd de cada resultado (1X2) entre todas as casas da resposta de "odds". */
export function melhoresOdds(resp: any): MelhoresOdds {
  const out: MelhoresOdds = { casa: null, empate: null, fora: null };
  const mapa = { Home: "casa", Draw: "empate", Away: "fora" } as const;
  for (const b of resp?.bookmakers ?? []) {
    const bet = (b.bets ?? []).find((x: any) => x.id === 1);
    for (const v of bet?.values ?? []) {
      const k = mapa[v.value as keyof typeof mapa];
      const odd = Number(v.odd);
      if (k && odd > 0 && (!out[k] || odd > out[k]!.odd)) out[k] = { odd, casa: b.name };
    }
  }
  return out;
}

/** Valor esperado (%) de apostar 1 na odd com a chance estimada. Positivo = EV+. */
export const ev = (probPct: number, odd: number) => Math.round((probPct / 100 * odd - 1) * 100);
