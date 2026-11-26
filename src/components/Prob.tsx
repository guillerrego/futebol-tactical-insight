import { cn } from "@/lib/utils";
import { destacarProb } from "@/lib/destaque";

/** Porcentagem com destaque quando chega a 75% ou mais. `sobrePrimario` para fundos na cor primária. */
export function Prob({ prob, sobrePrimario = false, className }: { prob: number; sobrePrimario?: boolean; className?: string }) {
  const forte = destacarProb(prob);
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap",
        forte && "rounded px-1.5 py-0.5 font-bold ring-1",
        forte && (sobrePrimario
          ? "bg-primary-foreground/15 text-primary-foreground ring-primary-foreground/50"
          : "bg-primary/20 text-primary ring-primary/60"),
        className,
      )}
    >
      {prob}%
    </span>
  );
}
