import { valorNBA } from "@/lib/nba-valor";

/** Selo de valor de uma linha da NBA com odd real da 99play: verde "EV+" ou cinza "sem valor". */
export function SeloValorNBA({ prob, odd }: { prob: number; odd: number }) {
  const v = valorNBA(prob, odd);
  if (!v.chance) return null;
  const titulo = `Chance ajustada pela odd da casa: ${v.chance}% · retorno esperado ${v.ev > 0 ? "+" : ""}${v.ev}%`;
  return v.ev > 0
    ? <span title={titulo} className="rounded bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary">EV+ {v.ev}%</span>
    : <span title={titulo} className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">sem valor</span>;
}
