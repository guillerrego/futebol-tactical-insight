import { matrizPlacares, type Mercado } from "./mercados";
import type { Ultimos } from "./ultimos";

export const LIMITE_PRINCIPAIS = 85;
export const LINHAS = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5];

export type Entrada = {
  casa: string; fora: string;
  lc: number; lf: number; // média de gols esperada (temporada)
  ultCasa?: Ultimos | undefined; ultFora?: Ultimos | undefined;
  desfCasa: number; desfFora: number; // nº de desfalques
};

const fat = (k: number) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return f; };
const ate = (l: number, k: number) => Array.from({ length: k + 1 }, (_, i) => (Math.exp(-l) * l ** i) / fat(i)).reduce((s, x) => s + x, 0);

/** Gols esperados cruzando temporada + últimos 10 jogos (com peso nos recentes) + desfalques. */
export function golsEsperados(e: Entrada) {
  // Forma recente: últimos até 10 jogos com peso maior nos mais recentes; sem isso, a média simples dos últimos 7.
  const media = (u: Ultimos | undefined, campo: "golsPro" | "golsContra") =>
    (u?.mediaPeso ? u.mediaPeso[campo === "golsPro" ? "pro" : "contra"] : u?.jogos.length ? u[campo] / u.jogos.length : null);
  const mix = (...v: (number | null)[]) => { const ok = v.filter((x): x is number => x !== null && x > 0); return ok.length ? ok.reduce((s, x) => s + x, 0) / ok.length : 0; };
  let gc = mix(e.lc || null, media(e.ultCasa, "golsPro"), media(e.ultFora, "golsContra"));
  let gf = mix(e.lf || null, media(e.ultFora, "golsPro"), media(e.ultCasa, "golsContra"));
  // Cada desfalque tira 4% do ataque do time (máx 25%) e dá 3% ao adversário (máx 15%).
  const perda = (d: number) => 1 - Math.min(d * 0.04, 0.25);
  const ganho = (d: number) => 1 + Math.min(d * 0.03, 0.15);
  gc = gc * perda(e.desfCasa) * ganho(e.desfFora);
  gf = gf * perda(e.desfFora) * ganho(e.desfCasa);
  return { gc, gf };
}

export function mercadosPrincipais(e: Entrada, limite = LIMITE_PRINCIPAIS): Mercado[] {
  const { gc, gf } = golsEsperados(e);
  if (gc <= 0 && gf <= 0) return [];
  // Placares pela matriz de Dixon-Coles (corrige 0×0, 1×0, 0×1 e 1×1 do Poisson independente).
  const m = matrizPlacares(gc, gf);
  const soma = (f: (i: number, j: number) => boolean) => m.reduce((s, l, i) => s + l.reduce((t, x, j) => (f(i, j) ? t + x : t), 0), 0);
  const out: Mercado[] = [];
  for (const [nome, lado] of [[e.casa, 0], [e.fora, 1]] as const) {
    const gols = (i: number, j: number) => (lado === 0 ? i : j);
    out.push({ nome: `${nome} marca`, prob: soma((i, j) => gols(i, j) > 0) * 100 });
    out.push({ nome: `${nome} marca 2+`, prob: soma((i, j) => gols(i, j) > 1) * 100 });
    out.push({ nome: `${nome} não marca`, prob: soma((i, j) => gols(i, j) === 0) * 100 });
  }
  for (const linha of LINHAS) {
    const u = soma((i, j) => i + j <= Math.floor(linha));
    out.push({ nome: `Mais de ${linha} gols`, prob: (1 - u) * 100 }, { nome: `Menos de ${linha} gols`, prob: u * 100 });
  }
  return out.map((m) => ({ ...m, prob: Math.round(Math.min(m.prob, 99)) })).filter((m) => m.prob >= limite).sort((a, b) => b.prob - a.prob);
}

function faixa(t: number) {
  const pk = (k: number) => (Math.exp(-t) * t ** k) / fat(k);
  let ini = Math.round(t), fim = ini, soma = pk(ini);
  while (soma < 0.7) {
    const a = ini > 0 ? pk(ini - 1) : -1, b = pk(fim + 1);
    if (a >= b) { ini--; soma += a; } else { fim++; soma += b; }
  }
  let prov = 0;
  for (let k = 1; k <= 8; k++) if (pk(k) > pk(prov)) prov = k;
  return { media: Math.round(t * 10) / 10, min: ini, max: fim, provavel: prov, chance: Math.round(soma * 100) };
}

/** Quantos gols devem sair na partida e por time: média, faixa mais provável (~70%) e número mais provável. */
export function previsaoGols(e: Entrada) {
  const { gc, gf } = golsEsperados(e);
  if (gc + gf <= 0) return null;
  const t = faixa(gc + gf);
  return { total: t.media, min: t.min, max: t.max, chance: t.chance, casa: Math.round(gc * 10) / 10, fora: Math.round(gf * 10) / 10,
    timeCasa: faixa(gc), timeFora: faixa(gf),
    linhas: linhasDe(gc + gf), linhasCasa: linhasDe(gc), linhasFora: linhasDe(gf) };
}

function linhasDe(l: number) {
  return LINHAS.map((linha) => { const menos = Math.min(99, Math.max(1, Math.round(ate(l, Math.floor(linha)) * 100))); return { linha, mais: 100 - menos, menos }; });
}
