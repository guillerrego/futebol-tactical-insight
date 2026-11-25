import { oportunidadesElegiveis, type DadosAnalise } from "./analise-futebol";
import type { Mercado } from "./mercados";

export function mercadoDoSinal(jogo: DadosAnalise, agora: number): Mercado | null {
  const inicio = new Date(jogo.hora).getTime();
  if (jogo.status !== "NS" || !Number.isFinite(inicio) || inicio <= agora) return null;
  return oportunidadesElegiveis(jogo)[0] ?? null;
}