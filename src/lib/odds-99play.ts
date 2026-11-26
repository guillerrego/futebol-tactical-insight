/** Odds 1X2 lidas da página da 99play; não alteram recomendações nem apostas. */
export type Odd99 = { casa: string; fora: string; um: number; empate: number; dois: number };

export function lerOdds99(markdown: string): Odd99[] {
  const limpo = markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  const re = /\*\*([^*]+)\*\*[^*]*?\*\*VS\*\*[^*]*?\*\*([^*]+)\*\*\s*1 \*\*([\d.]+)\*\*X \*\*([\d.]+)\*\*2 \*\*([\d.]+)\*\*/g;
  const out: Odd99[] = [];
  for (const m of limpo.matchAll(re)) out.push({ casa: m[1]!.trim(), fora: m[2]!.trim(), um: Number(m[3]), empate: Number(m[4]), dois: Number(m[5]) });
  return out;
}

const IGNORAR = new Set(["fc", "sc", "ac", "cf", "cd", "afc", "club", "clube", "de", "the", "sk", "fk", "as", "us", "ss"]);
const tokens = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !IGNORAR.has(t));
export function mesmoTime(a: string, b: string) {
  const ta = tokens(a), tb = tokens(b);
  return ta.some((x) => tb.some((y) => x === y || (x.length >= 5 && y.length >= 5 && (x.startsWith(y) || y.startsWith(x)))));
}
export function oddsDoJogo(lista: Odd99[], casa: string, fora: string) {
  return lista.find((o) => mesmoTime(o.casa, casa) && mesmoTime(o.fora, fora)) ?? null;
}
