import { Button } from "@/components/ui/button";
import { useCupom, type SelecaoCupom } from "@/lib/cupom";
import { useApostasFeitas } from "@/lib/apostas-feitas";

/**
 * Botão padrão do app para pôr ou tirar uma seleção do cupom (futebol e NBA).
 * Se você já registrou essa seleção em Minhas apostas, aparece em vermelho "Já apostada".
 */
export function BotaoCupom({ sel, className = "" }: { sel: SelecaoCupom; className?: string }) {
  const cupom = useCupom();
  const apostada = useApostasFeitas()(sel);
  const no = cupom.tem(sel);
  return <span className="inline-flex items-center gap-1">
    {apostada && <span className="rounded bg-destructive px-1.5 py-0.5 text-[11px] font-semibold text-destructive-foreground" title={`Você já apostou: ${apostada}`}>{apostada.trim() === sel.mercado.trim() ? "Já apostada" : `Já apostada: ${apostada.replace(/^.+?\s*[·:]\s*(?=\d+\+)/, "")}`}</span>}
    <Button type="button" size="sm" variant={no ? "default" : apostada ? "destructive" : "outline"} className={`h-7 px-2 text-xs ${className}`} aria-pressed={no}
      aria-label={no ? `Tirar ${sel.mercado} do cupom` : `Pôr ${sel.mercado} no cupom${apostada ? " (já apostada)" : ""}`}
      onClick={() => (no ? cupom.remover(sel) : cupom.adicionar([sel]))}>{no ? "✓ No cupom" : "+ Cupom"}</Button>
  </span>;
}
