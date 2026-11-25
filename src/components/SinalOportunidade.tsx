import { CircleCheck } from "lucide-react";
import { mercadoDoSinal } from "@/lib/sinal-oportunidade";
import type { DadosAnalise } from "@/lib/analise-futebol";

export function SinalOportunidade({ jogo, agora }: { jogo: DadosAnalise; agora: number | null }) {
  if (agora === null) return null;
  const mercado = mercadoDoSinal(jogo, agora);
  if (!mercado) return null;
  return <div role="status" aria-label={`Oportunidade estatística em ${jogo.casa} contra ${jogo.fora}`} className="mt-3 flex items-start gap-3 border-l-4 border-opportunity bg-opportunity/10 px-3 py-2.5">
    <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-opportunity" />
    <div className="min-w-0">
      <p className="text-sm font-bold text-opportunity">Oportunidade estatística</p>
      <p className="mt-0.5 break-words text-sm text-foreground">{mercado.nome} · <strong>{mercado.prob}%</strong></p>
    </div>
  </div>;
}