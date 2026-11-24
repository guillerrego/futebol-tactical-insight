import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export const UNIDADE_CENTAVOS = 2222;
export const statusAposta = z.enum(["pendente", "ganhou", "perdeu", "anulada"]);
export const apostaSchema = z.object({
  fixture_id: z.number().int().positive(),
  jogo: z.string().trim().min(1).max(300),
  mercado: z.string().trim().min(1).max(300),
  probabilidade: z.number().min(0).max(100),
  unidades: z.number().positive().max(100000),
  odd: z.number().gt(1).max(100000),
  status: statusAposta,
});
export const pernaSchema = z.object({ fixture_id: z.number().int().positive(), jogo: z.string().trim().min(1).max(300), mercado: z.string().trim().min(1).max(300), probabilidade: z.number().min(0).max(100) });
export const multiplaSchema = z.object({ pernas: z.array(pernaSchema).min(2).max(20), unidades: z.number().positive().max(100000), odd: z.number().gt(1).max(100000) });
export type Perna = z.infer<typeof pernaSchema>;
/** Probabilidade combinada das pernas (independentes), em %. */
export const probMultipla = (pernas: Pick<Perna, "probabilidade">[]) => Math.round(pernas.reduce((p, x) => p * (x.probabilidade / 100), 1) * 1000) / 10;
export type Aposta = Database["public"]["Tables"]["apostas"]["Row"];
export type SelecaoAposta = Pick<Aposta, "fixture_id" | "jogo" | "mercado" | "probabilidade">;
export type StatusAposta = z.infer<typeof statusAposta>;
export const nomesStatus: Record<StatusAposta, string> = { pendente: "Pendente", ganhou: "Ganhou", perdeu: "Perdeu", anulada: "Anulada" };
export const dinheiro = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function valorAposta(unidades: number, unidadeCentavos = UNIDADE_CENTAVOS) {
  return Math.round(unidades * unidadeCentavos);
}
export function resultadoAposta(a: Pick<Aposta, "unidades" | "unidade_centavos" | "odd" | "status">) {
  const valor = valorAposta(a.unidades, a.unidade_centavos);
  const retorno = a.status === "ganhou" ? Math.round(valor * a.odd) : a.status === "anulada" ? valor : 0;
  return { valor, retorno, lucro: a.status === "pendente" ? 0 : retorno - valor };
}
export function balançoApostas(apostas: Aposta[]) {
  return apostas.reduce((b, a) => {
    const r = resultadoAposta(a);
    b.apostado += r.valor;
    if (a.status === "pendente") { b.pendente += r.valor; b.quantidadePendente++; }
    else { b.retorno += r.retorno; b.lucro += r.lucro; }
    if (r.lucro > 0) b.ganhos += r.lucro;
    if (r.lucro < 0) b.perdas -= r.lucro;
    return b;
  }, { apostado: 0, retorno: 0, lucro: 0, ganhos: 0, perdas: 0, pendente: 0, quantidadePendente: 0 });
}