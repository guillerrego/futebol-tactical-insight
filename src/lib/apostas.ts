import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

/** Valor de 1 unidade: R$ 25,00 (pedido do usuário em 13/12/2026; antes R$ 22,22). Apostas antigas guardam o valor da unidade delas. */
export const UNIDADE_CENTAVOS = 2500;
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
/** Unidades em reais (1 unidade = R$ 25,00), com sinal: "+R$ 60,00". */
export const emReais = (unidades: number) => `${unidades > 0 ? "+" : ""}${dinheiro(Math.round(unidades * UNIDADE_CENTAVOS))}`;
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
/** Recorta apenas os cálculos; o histórico completo continua disponível. */
export function apostasDoPeriodo<T extends Pick<Aposta, "criado_em">>(apostas: T[], inicio: string | null): T[] {
  if (!inicio) return apostas;
  const limite = Date.parse(inicio);
  return apostas.filter((a) => Date.parse(a.criado_em) >= limite);
}
/** Tipo do mercado, sem nomes de times, para agrupar o desempenho. */
export function tipoMercado(a: Pick<Aposta, "mercado" | "pernas">) {
  if (Array.isArray(a.pernas)) return "Múltipla";
  const m = a.mercado.toLowerCase();
  if (m.includes("handicap")) return "Handicap";
  if (m.includes("ambos")) return "Ambos marcam";
  if (/mais de .* gols/.test(m) && !/marca/.test(m)) return "Mais de gols";
  if (/menos de .* gols/.test(m)) return "Menos de gols";
  if (m.includes("marca")) return "Time marca / não marca";
  if (m.includes("empate") || m.includes(" ou ")) return "Dupla chance / empate";
  if (m.includes("vitória")) return "Vitória";
  return "Outros";
}
export type LinhaDesempenho = { nome: string; apostas: number; ganhou: number; perdeu: number; acerto: number; apostado: number; lucro: number; roi: number };
/** Desempenho das apostas já resolvidas, agrupado pela chave; ordenado do maior lucro ao menor. */
export function desempenhoPor<T extends Aposta>(apostas: T[], chave: (a: T) => string): LinhaDesempenho[] {
  const g = new Map<string, LinhaDesempenho>();
  for (const a of apostas) {
    if (a.status === "pendente" || a.status === "anulada") continue;
    const nome = chave(a);
    const l = g.get(nome) ?? { nome, apostas: 0, ganhou: 0, perdeu: 0, acerto: 0, apostado: 0, lucro: 0, roi: 0 };
    const r = resultadoAposta(a);
    l.apostas++; l.apostado += r.valor; l.lucro += r.lucro;
    if (a.status === "ganhou") l.ganhou++; else l.perdeu++;
    g.set(nome, l);
  }
  return [...g.values()].map((l) => ({ ...l, acerto: Math.round((l.ganhou / l.apostas) * 100), roi: l.apostado ? Math.round((l.lucro / l.apostado) * 100) : 0 })).sort((a, b) => b.lucro - a.lucro);
}
