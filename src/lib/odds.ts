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

/** Melhor odd entre as casas para cada mercado, com os mesmos nomes usados nos chips de mercados. */
export function oddsMercados(resp: any, casa: string, fora: string): Record<string, Odd> {
  const out: Record<string, Odd> = {};
  const por = (nome: string, odd: number, bk: string) => { if (odd > 0 && (!out[nome] || odd > out[nome]!.odd)) out[nome] = { odd, casa: bk }; };
  for (const b of resp?.bookmakers ?? []) {
    for (const bet of b.bets ?? []) {
      for (const v of bet.values ?? []) {
        const odd = Number(v.odd), val = String(v.value);
        const m = val.match(/^(Over|Under) (\d+\.5)$/);
        if (bet.id === 5 && m) por(`${m[1] === "Over" ? "Mais" : "Menos"} de ${m[2]} gols`, odd, b.name);
        if (bet.id === 8) por(`Ambos marcam: ${val === "Yes" ? "sim" : "não"}`, odd, b.name);
        if ((bet.id === 16 || bet.id === 17) && m) {
          const t = bet.id === 16 ? casa : fora;
          por(`${t}: ${m[1] === "Over" ? "Mais" : "Menos"} de ${m[2]}`, odd, b.name);
          if (val === "Over 0.5") por(`${t} marca`, odd, b.name);
          if (val === "Over 1.5") por(`${t} marca 2+`, odd, b.name);
          if (val === "Under 0.5") por(`${t} não marca`, odd, b.name);
        }
        if (bet.id === 12) {
          const dc: Record<string, string> = { "Home/Draw": `${casa} ou empate`, "Draw/Away": `${fora} ou empate`, "Home/Away": `${casa} ou ${fora} (sem empate)` };
          if (dc[val]) por(dc[val]!, odd, b.name);
        }
      }
    }
  }
  return out;
}
