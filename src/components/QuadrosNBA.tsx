/** Quadrinhos de números para os mercados de jogadores da NBA: rótulo pequeno em cima, número grande embaixo. */
export const numBR = (n: number) => String(n).replace(".", ",");

export type Quadro = { rotulo: string; valor: string; sub?: string; tom?: "bom" | "ruim" | "neutro" };

/** `tom`: verde quando passa da linha, vermelho quando fica abaixo, cinza quando é só informação. */
export function Quadros({ itens }: { itens: Quadro[] }) {
  return <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4">{itens.map((q) => {
    const cor = q.tom === "bom" ? "border-primary/40 bg-primary/10 text-primary" : q.tom === "ruim" ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-border bg-muted/40 text-foreground";
    return <div key={q.rotulo} className={`rounded-md border px-2 py-1 text-center ${cor}`}>
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{q.rotulo}</p>
      <p className="text-base font-bold leading-tight">{q.valor}</p>
      {q.sub && <p className="text-[10px] text-muted-foreground">{q.sub}</p>}
    </div>;
  })}</div>;
}

/** Tom de um número comparado com a linha. */
export const tomLinha = (v: number, linha: number): Quadro["tom"] => (v >= linha ? "bom" : "ruim");
