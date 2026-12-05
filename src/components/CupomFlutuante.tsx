import { Link } from "@tanstack/react-router";
import { useCupom } from "@/lib/cupom";

/** Aviso fixo no canto quando há seleções no cupom, com atalho para registrar a aposta. */
export function CupomFlutuante({ esporte, origem }: { esporte?: "futebol" | "nba"; origem?: "dia" }) {
  const { lista, limpar } = useCupom();
  if (!lista.length) return null;
  return <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full border border-primary bg-card px-4 py-2 shadow-lg pb-[max(0.5rem,env(safe-area-inset-bottom))]">
    <Link to="/apostas" search={origem ? { origem } : esporte ? { esporte } : {}} className="text-sm font-semibold text-primary">Cupom · {lista.length} {lista.length === 1 ? "seleção" : "seleções"} → Registrar</Link>
    <button type="button" onClick={limpar} className="text-xs text-muted-foreground hover:text-foreground" aria-label="Limpar o cupom">Limpar</button>
  </div>;
}
