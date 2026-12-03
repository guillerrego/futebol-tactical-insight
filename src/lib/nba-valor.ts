// Valor (EV) das linhas da NBA com odd da 99play, odd mínima dos jogadores e avisos de jogo. Regras puras.
import { chanceAjustada } from "./odds-99play";
import type { ContextoTimeNBA } from "./nba-jogadores";

/**
 * Valor de uma aposta da NBA: a chance do app é misturada com a chance que a odd da casa indica
 * (mesma regra do futebol, para não confiar cegamente no modelo) e o EV é chance × odd − 1, em %.
 */
export function valorNBA(prob: number, odd: number): { chance: number; ev: number } {
  if (!(odd > 1) || !(prob > 0)) return { chance: 0, ev: 0 };
  const chance = chanceAjustada(prob, odd);
  return { chance, ev: Math.round((chance / 100 * odd - 1) * 100) };
}

/** Folga sobre a odd justa (5%) para cobrir erro do modelo. */
export const FOLGA_ODD_NBA = 1.05;
/** Odd a partir da qual a aposta tem valor pela chance do app, com folga. Ex.: 80% → 1,31. */
export const oddMinimaNBA = (prob: number) => (prob > 0 ? Math.round(100 / prob * FOLGA_ODD_NBA * 100) / 100 : 0);

export type AlertaJogoNBA = { tipo: "b2b" | "lavada"; texto: string };

/** Avisos do jogo para os mercados de jogadores: time em jogo seguido e risco de lavada. */
export function alertasJogoNBA(contexto: Record<string, ContextoTimeNBA>, nomes: Record<string, string>): AlertaJogoNBA[] {
  const out: AlertaJogoNBA[] = [];
  for (const [id, c] of Object.entries(contexto)) {
    if (c.b2b) out.push({ tipo: "b2b", texto: `${nomes[id] ?? "Time"} joga em dias seguidos: cansaço costuma tirar um pouco de produção e minutos.` });
  }
  const favorito = Object.entries(contexto).find(([, c]) => c.lavada && c.margem > 0);
  if (favorito) out.push({ tipo: "lavada", texto: `Risco de lavada: diferença esperada de ~${Math.round(favorito[1].margem)} pontos a favor de ${nomes[favorito[0]] ?? "um time"}. Titulares podem sair cedo no 4º quarto.` });
  return out;
}

/** O ajuste do mercado é um aviso de risco (jogo seguido ou lavada)? */
export const ajusteDeRisco = (a: string) => a === "jogo seguido" || a.startsWith("risco de lavada");
