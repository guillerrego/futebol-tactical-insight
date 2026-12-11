import { temValor } from "@/lib/ev-minimo";
import { valorNBA } from "@/lib/nba-valor";
import { useCalibracao } from "@/lib/use-calibracao";

/** Selo de valor de uma linha da NBA com odd real da 99play: verde "EV+" ou cinza "sem valor". */
export function SeloValorNBA({ prob, odd }: { prob: number; odd: number }) {
  // Chance corrigida pelo histórico de acertos dos totais antes de calcular o valor.
  const cal = useCalibracao();
  const corrigida = cal.corrigir("nbaTotais", prob);
  const v = valorNBA(corrigida, odd);
  if (!v.chance) return null;
  const titulo = `${corrigida !== prob ? `Corrigida pelo histórico: ${prob}% → ${corrigida}% · ` : ""}Chance ajustada pela odd da casa: ${v.chance}% · retorno esperado ${v.ev > 0 ? "+" : ""}${v.ev}%`;
  return temValor(v.ev)
    ? <span title={titulo} className="rounded bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary">EV+ {v.ev}%</span>
    : <span title={titulo} className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">sem valor</span>;
}
