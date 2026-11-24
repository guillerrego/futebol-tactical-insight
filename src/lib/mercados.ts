export type Mercado = { nome: string; prob: number };
export const LIMITE = 75;

const n = (v: unknown) => Number(String(v ?? "").replace("%", "")) || 0;

function poisson(l: number, k: number) {
  let f = 1;
  for (let i = 2; i <= k; i++) f *= i;
  return (Math.exp(-l) * l ** k) / f;
}

/** Calcula probabilidades por mercado a partir da resposta de "predictions" da API-Football. */
export function calcularMercados(p: any, casa: string, fora: string, limite = LIMITE): Mercado[] {
  const pc = n(p?.predictions?.percent?.home), pe = n(p?.predictions?.percent?.draw), pf = n(p?.predictions?.percent?.away);
  const h = p?.teams?.home?.league?.goals, a = p?.teams?.away?.league?.goals;
  const lc = (n(h?.for?.average?.home) + n(a?.against?.average?.away)) / 2;
  const lf = (n(a?.for?.average?.away) + n(h?.against?.average?.home)) / 2;
  const out: Mercado[] = [
    { nome: `Vitória ${casa}`, prob: pc },
    { nome: `Vitória ${fora}`, prob: pf },
    { nome: `${casa} ou empate`, prob: pc + pe },
    { nome: `${fora} ou empate`, prob: pf + pe },
    { nome: `${casa} ou ${fora} (sem empate)`, prob: pc + pf },
  ];
  if (lc > 0 || lf > 0) {
    const t = lc + lf;
    const ate = (k: number) => Array.from({ length: k + 1 }, (_, i) => poisson(t, i)).reduce((s, x) => s + x, 0);
    const ambos = (1 - Math.exp(-lc)) * (1 - Math.exp(-lf));
    for (const linha of [0.5, 1.5, 2.5, 3.5]) {
      const under = ate(Math.floor(linha));
      out.push({ nome: `Mais de ${linha} gols`, prob: (1 - under) * 100 });
      out.push({ nome: `Menos de ${linha} gols`, prob: under * 100 });
    }
    out.push({ nome: "Ambos marcam: sim", prob: ambos * 100 }, { nome: "Ambos marcam: não", prob: (1 - ambos) * 100 });
    out.push({ nome: `${casa} marca`, prob: (1 - Math.exp(-lc)) * 100 }, { nome: `${fora} marca`, prob: (1 - Math.exp(-lf)) * 100 });
  }
  return out
    .map((m) => ({ ...m, prob: Math.round(Math.min(m.prob, 99)) }))
    .filter((m) => m.prob >= limite)
    .sort((x, y) => y.prob - x.prob);
}
