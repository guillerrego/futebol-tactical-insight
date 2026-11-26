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

export type OportunidadeEV = { id: number; jogo: string; resultado: string; prob: number; odd: number; ev: number };
type JogoEV = { id: number; casa: string; fora: string; placar?: string | null; percent: { casa: number; empate: number; fora: number } };
/** Só entram na lista resultados com probabilidade estimada a partir de 75%. */
export const PROB_MINIMA_EV = 75;
/** EV+ = chance estimada × odd da 99play − 1 acima de zero. */
export function oportunidadesEV(jogos: JogoEV[], lista: Odd99[]): OportunidadeEV[] {
  return jogos.flatMap((j) => {
    const o = j.placar ? null : oddsDoJogo(lista, j.casa, j.fora);
    if (!o) return [];
    return ([[j.casa, j.percent.casa, o.um], ["Empate", j.percent.empate, o.empate], [j.fora, j.percent.fora, o.dois]] as const)
      .map(([resultado, prob, odd]) => ({ id: j.id, jogo: `${j.casa} × ${j.fora}`, resultado, prob, odd, ev: Math.round((prob / 100 * odd - 1) * 100) }))
      .filter((x) => x.prob >= PROB_MINIMA_EV && x.ev > 0);
  }).sort((a, b) => b.ev - a.ev);
}
