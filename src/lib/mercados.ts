export type Mercado = { nome: string; prob: number };
export const LIMITE = 75;

const n = (v: unknown) => Number(String(v ?? "").replace("%", "")) || 0;

function poisson(l: number, k: number) {
  let f = 1;
  for (let i = 2; i <= k; i++) f *= i;
  return (Math.exp(-l) * l ** k) / f;
}

/**
 * Dixon-Coles (1997): o Poisson independente erra os placares baixos — no futebol, 0×0 e 1×1 saem mais do que ele
 * prevê, e 1×0/0×1 um pouco menos. O fator τ corrige só esses quatro placares; ρ = −0,10 é o valor típico das ligas
 * europeias nos estudos (entre −0,05 e −0,15).
 */
export const RHO_DIXON_COLES = -0.1;
export function tauDixonColes(i: number, j: number, lc: number, lf: number, rho = RHO_DIXON_COLES) {
  if (i === 0 && j === 0) return 1 - lc * lf * rho;
  if (i === 0 && j === 1) return 1 + lc * rho;
  if (i === 1 && j === 0) return 1 + lf * rho;
  if (i === 1 && j === 1) return 1 - rho;
  return 1;
}

/** Matriz de placares (0 a 10 gols cada) com a correção de Dixon-Coles, somando 1. */
export function matrizPlacares(lc: number, lf: number, rho = RHO_DIXON_COLES): number[][] {
  // ρ limitado para o fator nunca ficar negativo com médias altas.
  const r = Math.max(rho, -1 / Math.max(lc, lf, 1e-9), -1 / Math.max(lc * lf, 1e-9) + 1e-9);
  const m = Array.from({ length: 11 }, (_, i) => Array.from({ length: 11 }, (_, j) => poisson(lc, i) * poisson(lf, j) * tauDixonColes(i, j, lc, lf, r)));
  const soma = m.flat().reduce((s, x) => s + x, 0);
  return m.map((l) => l.map((x) => x / soma));
}

/** Calcula probabilidades por mercado a partir da resposta de "predictions" da API-Football. */
export type AjusteMercados = { vitoria: number; fatorCasa: number; fatorFora: number; porMercado?: (nome: string, prob: number) => number;
  /** 1x2 (0–100) da conta que aprende (16/12/2026): quando vem, substitui o percentual da fonte nos mercados de resultado. */
  resultado?: { casa: number; empate: number; fora: number } };

/**
 * `ajuste` (os 5 pontos do jogo): `vitoria` passa pontos percentuais do visitante para o mandante, os fatores
 * multiplicam os gols esperados de cada time e `porMercado` (confronto direto) mexe em cada mercado no fim.
 */
export function calcularMercados(p: any, casa: string, fora: string, limite = LIMITE, ajuste?: AjusteMercados): Mercado[] {
  const v = ajuste?.vitoria ?? 0;
  const r = ajuste?.resultado;
  const pe = r ? r.empate : n(p?.predictions?.percent?.draw);
  const pc0 = n(p?.predictions?.percent?.home), pf0 = n(p?.predictions?.percent?.away);
  const pc = r ? r.casa : pc0 + pf0 > 0 ? Math.max(1, pc0 + v) : pc0, pf = r ? r.fora : pc0 + pf0 > 0 ? Math.max(1, pf0 - v) : pf0;
  const h = p?.teams?.home?.league?.goals, a = p?.teams?.away?.league?.goals;
  const lc = (n(h?.for?.average?.home) + n(a?.against?.average?.away)) / 2 * (ajuste?.fatorCasa ?? 1);
  const lf = (n(a?.for?.average?.away) + n(h?.against?.average?.home)) / 2 * (ajuste?.fatorFora ?? 1);
  const out: Mercado[] = [
    { nome: `Vitória ${casa}`, prob: pc },
    { nome: `Vitória ${fora}`, prob: pf },
    { nome: `${casa} ou empate`, prob: pc + pe },
    { nome: `${fora} ou empate`, prob: pf + pe },
    { nome: `${casa} ou ${fora} (sem empate)`, prob: pc + pf },
  ];
  if (lc > 0 || lf > 0) {
    // Placares pela matriz de Dixon-Coles (gols do jogo, ambos marcam, cada time marca e handicaps).
    const m = matrizPlacares(lc, lf);
    const soma = (f: (i: number, j: number) => boolean) => m.reduce((s, l, i) => s + l.reduce((t, x, j) => (f(i, j) ? t + x : t), 0), 0);
    for (const linha of [0.5, 1.5, 2.5, 3.5, 4.5, 5.5]) {
      const under = soma((i, j) => i + j <= Math.floor(linha));
      out.push({ nome: `Mais de ${linha} gols`, prob: (1 - under) * 100 });
      out.push({ nome: `Menos de ${linha} gols`, prob: under * 100 });
    }
    const ambos = soma((i, j) => i > 0 && j > 0);
    out.push({ nome: "Ambos marcam: sim", prob: ambos * 100 }, { nome: "Ambos marcam: não", prob: (1 - ambos) * 100 });
    out.push({ nome: `${casa} marca`, prob: soma((i) => i > 0) * 100 }, { nome: `${fora} marca`, prob: soma((_, j) => j > 0) * 100 });
    out.push(...handicaps(lc, lf, casa, fora));
    out.push(...mercadosExtras(m, casa, fora, { casa: pc, empate: pe, fora: pf }));
  }
  return out
    .map((m) => ({ ...m, prob: Math.round(Math.min(ajuste?.porMercado ? ajuste.porMercado(m.nome, m.prob) : m.prob, 99)) }))
    .filter((m) => m.prob >= limite)
    .sort((x, y) => y.prob - x.prob);
}

/** Handicap de linhas meia (±1.5, ±2.5), sem devolução, pela diferença de gols da matriz de Dixon-Coles. */
export function handicaps(lc: number, lf: number, casa: string, fora: string): Mercado[] {
  const dif: Record<number, number> = {};
  const m = matrizPlacares(lc, lf);
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) dif[i - j] = (dif[i - j] ?? 0) + m[i]![j]!;
  const p = (f: (d: number) => boolean) => Object.entries(dif).reduce((s, [d, v]) => (f(Number(d)) ? s + v : s), 0) * 100;
  return [1.5, 2.5, 3.5].flatMap((l) => [
    { nome: `Handicap ${casa} -${l}`, prob: p((d) => d > l) },
    { nome: `Handicap ${casa} +${l}`, prob: p((d) => d > -l) },
    { nome: `Handicap ${fora} -${l}`, prob: p((d) => -d > l) },
    { nome: `Handicap ${fora} +${l}`, prob: p((d) => -d > -l) },
  ]);
}

/**
 * Mais mercados pela mesma matriz de placares (pedido do usuário: "todos os mercados possíveis"), todos conferíveis
 * pelo placar final: gols de cada time (0,5 a 2,5), resultado + ambos marcam, resultado + total de gols,
 * vence sem sofrer gol e gols par/ímpar. Nas combinações com o resultado, a chance do resultado vem da previsão
 * (`pct`, igual às linhas de vitória) e a parte de gols vem da matriz.
 */
export function mercadosExtras(m: number[][], casa: string, fora: string, pct: { casa: number; empate: number; fora: number }): Mercado[] {
  const soma = (f: (i: number, j: number) => boolean) => m.reduce((s, l, i) => s + l.reduce((t, x, j) => (f(i, j) ? t + x : t), 0), 0);
  const out: Mercado[] = [];
  for (const [nome, lado] of [[casa, 0], [fora, 1]] as const) {
    const g = (i: number, j: number) => (lado === 0 ? i : j);
    for (const l of [0.5, 1.5, 2.5]) {
      const mais = soma((i, j) => g(i, j) > l);
      out.push({ nome: `${nome}: Mais de ${l} gols`, prob: mais * 100 }, { nome: `${nome}: Menos de ${l} gols`, prob: (1 - mais) * 100 });
    }
  }
  const resultados = [
    { nome: `Vitória ${casa}`, f: (i: number, j: number) => i > j, p: pct.casa },
    { nome: "Empate", f: (i: number, j: number) => i === j, p: pct.empate },
    { nome: `Vitória ${fora}`, f: (i: number, j: number) => j > i, p: pct.fora },
  ];
  for (const r of resultados) {
    const base = soma(r.f);
    if (base <= 0 || r.p <= 0) continue;
    const junto = (f: (i: number, j: number) => boolean) => (soma((i, j) => r.f(i, j) && f(i, j)) / base) * r.p;
    out.push({ nome: `${r.nome} e ambos marcam`, prob: junto((i, j) => i > 0 && j > 0) });
    for (const l of [1.5, 2.5, 3.5]) {
      out.push({ nome: `${r.nome} e Mais de ${l} gols`, prob: junto((i, j) => i + j > l) }, { nome: `${r.nome} e Menos de ${l} gols`, prob: junto((i, j) => i + j < l) });
    }
    if (r.nome !== "Empate") out.push({ nome: `${r.nome.replace("Vitória ", "")} vence sem sofrer gol`, prob: junto((i, j) => (r.f === resultados[0]!.f ? j === 0 : i === 0)) });
  }
  const impar = soma((i, j) => (i + j) % 2 === 1);
  out.push({ nome: "Gols: ímpar", prob: impar * 100 }, { nome: "Gols: par", prob: (1 - impar) * 100 });
  return out;
}
