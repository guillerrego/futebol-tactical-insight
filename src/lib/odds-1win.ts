/**
 * 1win como terceira casa (27/12/2026, pedido do usuário). As odds NÃO são lidas aqui: a IA de futebol e NBA
 * (Edge Function `ia-1win`, mesmo Supabase) já lê a 1win de 10 em 10 min e grava:
 * - futebol: `ia_fut_modelo` id `odds1w` → { jogos: { [fixture API-Football]: { m, url } } }, com m nas chaves
 *   1 X 2 1X X2 12, bs/bn (ambas sim/não), oN/uN (mais/menos de N,5 gols), coN/cuN e foN/fuN (gols de cada time),
 *   hc±N / hf±N (handicap ±N,5);
 * - NBA: `ia_nba_modelo` id `odds1w` → { jogos: { [id ESPN]: { t, c, f, h: [linha, odd1, odd2][], jp, jpl, url? } } },
 *   t = total (mais, menos), c/f = pontos do mandante/visitante, h = handicap com a linha do mandante (mandante, visitante),
 *   jp/jpl = jogadores [nome, _, estat (pts/reb/ast/tpm), linha, "o", odd, casa].
 * Aqui só se traduz o nome do mercado do app para essas chaves.
 */
import { mesmoTime, oddDoMercado99, type Odd99 } from "./odds-99play";
import { mesmoJogador } from "./odds-velvet";

export type Jogo1wFut = { m: Record<string, number>; url?: string };
export type Linha1w = [number, number, number];
export type Jogo1wNBA = { t?: Linha1w[]; c?: Linha1w[]; f?: Linha1w[]; h?: Linha1w[]; jp?: unknown[][]; jpl?: unknown[][]; url?: string };

/** Mercados do futebol da 1win com os nomes do app (mesmo formato da 99play, com {C}/{F}). */
export function mercados1winFut(m: Record<string, number>): Odd99 {
  const mer: Record<string, number> = {};
  const p = (k: string, v: number | undefined) => { if (v && v > 1) mer[k] = v; };
  p("Vitória {C}", m["1"]); p("Vitória {F}", m["2"]);
  p("{C} ou empate", m["1X"]); p("{F} ou empate", m["X2"]); p("{C} ou {F} (sem empate)", m["12"]);
  p("Ambos marcam: sim", m["bs"]); p("Ambos marcam: não", m["bn"]);
  for (const [k, v] of Object.entries(m)) {
    let r = k.match(/^([ou])(\d+)$/);
    if (r) { p(`${r[1] === "o" ? "Mais" : "Menos"} de ${r[2]}.5 gols`, v); continue; }
    r = k.match(/^([cf])([ou])(\d+)$/);
    if (r) {
      const tag = r[1] === "c" ? "{C}" : "{F}", mais = r[2] === "o", n = Number(r[3]);
      p(`${tag}: ${mais ? "Mais" : "Menos"} de ${n}.5 gols`, v);
      if (n === 0) p(mais ? `${tag} marca` : `${tag} não marca`, v);
      if (n === 1 && mais) p(`${tag} marca 2+`, v);
      continue;
    }
    r = k.match(/^h([cf])([+-])(\d+)$/);
    if (r) p(`Handicap ${r[1] === "c" ? "{C}" : "{F}"} ${r[2]}${r[3]}.5`, v);
  }
  return { eventoId: 0, casa: "", fora: "", um: m["1"] ?? 0, empate: m["X"] ?? 0, dois: m["2"] ?? 0, mercados: mer };
}

export function odd1winFut(j: Jogo1wFut, casa: string, fora: string, mercado: string): number | undefined {
  return oddDoMercado99(mercados1winFut(j.m), casa, fora, mercado);
}

const ESTAT_1W: [RegExp, string][] = [[/^pontos$/i, "pts"], [/^rebotes$/i, "reb"], [/^assist[eê]ncias$/i, "ast"], [/^cestas de 3$/i, "tpm"]];
const achaLinha = (l: Linha1w[] | undefined, linha: number, i: 1 | 2) => l?.find((x) => Math.abs(x[0] - linha) < 0.01)?.[i];

/** casa = mandante, fora = visitante (no app da NBA o jogo é "Visitante @ Mandante"). */
export function odd1winNBA(j: Jogo1wNBA, casa: string, fora: string, mercado: string): number | undefined {
  const s = mercado.trim();
  const lado = (t: string): "c" | "f" | null => (mesmoTime(t, casa) && !mesmoTime(t, fora) ? "c" : mesmoTime(t, fora) && !mesmoTime(t, casa) ? "f" : null);
  let r = s.match(/^(.+?)\s*[·:]\s*(\d+)\+\s*(.+)$/);
  if (r) {
    const est = ESTAT_1W.find(([re]) => re.test(r![3]!.trim()))?.[1];
    if (!est) return undefined;
    const linha = Number(r[2]) - 0.5;
    const row = [...(j.jp ?? []), ...(j.jpl ?? [])].find((x) => typeof x[0] === "string" && mesmoJogador(x[0], r![1]!) && x[2] === est && Math.abs(Number(x[3]) - linha) < 0.01 && x[4] === "o");
    const odd = Number(row?.[5]);
    return odd > 1 ? odd : undefined;
  }
  r = s.match(/^(?:total do jogo:\s*)?(Mais|Menos) de (\d+(?:\.\d+)?) pontos$/i);
  if (r) return achaLinha(j.t, Number(r[2]), /^mais$/i.test(r[1]!) ? 1 : 2);
  r = s.match(/^(.+?):\s*(Mais|Menos) de (\d+(?:\.\d+)?) pontos$/i);
  if (r) { const l = lado(r[1]!); return l ? achaLinha(l === "c" ? j.c : j.f, Number(r[3]), /^mais$/i.test(r[2]!) ? 1 : 2) : undefined; }
  r = s.match(/^Handicap (.+?) ([+-]\d+(?:\.\d+)?)$/i);
  if (r) { const l = lado(r[1]!), v = Number(r[2]); return l === "c" ? achaLinha(j.h, v, 1) : l === "f" ? achaLinha(j.h, -v, 2) : undefined; }
  return undefined;
}
