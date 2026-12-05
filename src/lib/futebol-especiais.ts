// Mercados especiais do futebol: gols no 1º tempo, escanteios e cartões. Regras puras.

/** Parte dos gols que sai no 1º tempo (média das principais ligas). */
export const FRACAO_GOLS_1T = 0.45;
/** Jogos mínimos de cada time para estimar escanteios e cartões. */
export const MIN_JOGOS_ESPECIAIS = 5;

const fat = (n: number) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const poissonAte = (lam: number, k: number) => { let s = 0; for (let i = 0; i <= k; i++) s += Math.exp(-lam) * lam ** i / fat(i); return s; };
function normal(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const p = 0.3989423 * Math.exp((-x * x) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Gols no 1º tempo (Poisson com 45% dos gols esperados do jogo), linhas 0,5 a 2,5. */
export function mercadosPrimeiroTempo(lc: number, lf: number): { nome: string; prob: number }[] {
  if (!(lc > 0) || !(lf > 0)) return [];
  const lam = FRACAO_GOLS_1T * (lc + lf);
  return [0, 1, 2].flatMap((k) => {
    const menos = poissonAte(lam, k) * 100;
    return [{ nome: `1º tempo: Mais de ${k}.5 gols`, prob: r1(100 - menos) }, { nome: `1º tempo: Menos de ${k}.5 gols`, prob: r1(menos) }];
  });
}

/** Médias dos últimos jogos de um time: escanteios a favor/contra e cartões dele/do adversário. */
export type EspeciaisTime = { jogos: number; escFeitos: number; escSofridos: number; cartFeitos: number; cartRival: number };
export type EstatJogoFut = Record<string, { esc: number; cart: number }>;

/** Resume os jogos de um time (estatísticas por jogo, chave = id do time). */
export function resumirEspeciais(timeId: number, jogos: EstatJogoFut[]): EspeciaisTime {
  const validos = jogos.flatMap((j) => {
    const eu = j[String(timeId)], rival = Object.entries(j).find(([k]) => k !== String(timeId))?.[1];
    return eu && rival ? [{ eu, rival }] : [];
  });
  const n = validos.length, m = (f: (x: (typeof validos)[number]) => number) => (n ? validos.reduce((s, x) => s + f(x), 0) / n : 0);
  return { jogos: n, escFeitos: m((x) => x.eu.esc), escSofridos: m((x) => x.rival.esc), cartFeitos: m((x) => x.eu.cart), cartRival: m((x) => x.rival.cart) };
}

/**
 * Escanteios e cartões do jogo: média esperada = (o que cada time faz + o que o adversário cede)/2, somando os dois;
 * contagens com mais variação que a Poisson (desvio √(1,35 × média) escanteios, √(1,25 × média) cartões).
 */
export function mercadosEscanteiosCartoes(casa: EspeciaisTime, fora: EspeciaisTime): { nome: string; prob: number }[] {
  if (casa.jogos < MIN_JOGOS_ESPECIAIS || fora.jogos < MIN_JOGOS_ESPECIAIS) return [];
  const esc = (casa.escFeitos + fora.escSofridos) / 2 + (fora.escFeitos + casa.escSofridos) / 2;
  const cart = (casa.cartFeitos + fora.cartRival) / 2 + (fora.cartFeitos + casa.cartRival) / 2;
  const out: { nome: string; prob: number }[] = [];
  const linhas = (rotulo: string, media: number, fator: number, de: number, ate: number) => {
    const sd = Math.sqrt(media * fator);
    if (!(sd > 0)) return;
    for (let l = de; l <= ate; l++) {
      const mais = (1 - normal((l + 0.5 - media) / sd)) * 100;
      out.push({ nome: `${rotulo}: Mais de ${l}.5`, prob: r1(mais) }, { nome: `${rotulo}: Menos de ${l}.5`, prob: r1(100 - mais) });
    }
  };
  linhas("Escanteios", esc, 1.35, 5, 14);
  linhas("Cartões", cart, 1.25, 1, 8);
  return out;
}

/** Acerto de um mercado especial pelo resultado (null se não for um deles ou faltar o dado). */
export function acertouEspecial(mercado: string, r: { gc1t?: number; gf1t?: number; escanteios?: number; cartoes?: number }): boolean | null {
  let m = mercado.match(/^1º tempo: (Mais|Menos) de ([\d.]+) gols$/);
  if (m) return r.gc1t === undefined || r.gf1t === undefined ? null : m[1] === "Mais" ? r.gc1t + r.gf1t > Number(m[2]) : r.gc1t + r.gf1t < Number(m[2]);
  m = mercado.match(/^(Escanteios|Cartões): (Mais|Menos) de ([\d.]+)$/);
  if (!m) return null;
  const v = m[1] === "Escanteios" ? r.escanteios : r.cartoes;
  return v === undefined ? null : m[2] === "Mais" ? v > Number(m[3]) : v < Number(m[3]);
}

export const ehEspecial = (mercado: string) => /^(1º tempo: |Escanteios: |Cartões: )/.test(mercado);
