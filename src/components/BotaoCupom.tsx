import { Button } from "@/components/ui/button";
import { useCupom, type SelecaoCupom } from "@/lib/cupom";

/** Botão padrão do app para pôr ou tirar uma seleção do cupom (futebol e NBA). */
export function BotaoCupom({ sel, className = "" }: { sel: SelecaoCupom; className?: string }) {
  const cupom = useCupom();
  const no = cupom.tem(sel);
  return <Button type="button" size="sm" variant={no ? "default" : "outline"} className={`h-7 px-2 text-xs ${className}`} aria-pressed={no}
    aria-label={no ? `Tirar ${sel.mercado} do cupom` : `Pôr ${sel.mercado} no cupom`}
    onClick={() => (no ? cupom.remover(sel) : cupom.adicionar([sel]))}>{no ? "✓ No cupom" : "+ Cupom"}</Button>;
}
