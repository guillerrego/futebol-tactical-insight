// Lucro e ROI das apostas da NBA separados por tipo de mercado. Regras puras, usadas no navegador.

import { RE_ESTAT_NBA } from "./nba-liquidacao";

export type TipoMercadoNBA = "Jogador · pontos" | "Jogador · rebotes" | "Jogador · assistências" | "Jogador · cestas de 3" | "Jogador · combinados"
  | "Pontos do time" | "Total do jogo" | "Vencedor" | "Múltiplas" | "Outros";

/** Tipo do mercado pelo nome que o app gera (o mesmo que a conferência automática entende). */
export function tipoMercadoNBA(mercado: string, pernas?: unknown): TipoMercadoNBA {
  if (Array.isArray(pernas) && pernas.length > 1) return "Múltiplas";
  const m = mercado.trim();
  const j = m.match(new RegExp(`[·:]\\s*\\d+\\+\\s*${RE_ESTAT_NBA}$`, "i"));
  if (j) {
    const e = j[1]!.toLowerCase();
    return e.includes("+") ? "Jogador · combinados" : e === "pontos" ? "Jogador · pontos" : e === "rebotes" ? "Jogador · rebotes" : e.startsWith("assist") ? "Jogador · assistências" : "Jogador · cestas de 3";
  }
  const t = m.match(/^(?:(.+?)\s*:\s*)?(mais|menos) de \d+(?:[.,]\d+)? pontos$/i);
  if (t) return !t[1] || /^total do jogo$/i.test(t[1].trim()) ? "Total do jogo" : "Pontos do time";
  if (/^vit[oó]ria /i.test(m)) return "Vencedor";
  return "Outros";
}

export type LinhaLucroTipo = { tipo: TipoMercadoNBA; resolvidas: number; ganhou: number; acerto: number; apostado: number; lucro: number; roi: number };

/**
 * Agrupa apostas resolvidas (ganhou/perdeu; anuladas e pendentes ficam de fora) por tipo.
 * Valores em centavos. Ordena do maior lucro para o menor, para o que dá prejuízo ficar no fim.
 */
export function lucroPorTipoNBA(apostas: { mercado: string; pernas?: unknown; odd: number; valor: number; status: string }[]): LinhaLucroTipo[] {
  const grupos = new Map<TipoMercadoNBA, LinhaLucroTipo>();
  for (const a of apostas) {
    if (a.status !== "ganhou" && a.status !== "perdeu") continue;
    const tipo = tipoMercadoNBA(a.mercado, a.pernas);
    const g = grupos.get(tipo) ?? { tipo, resolvidas: 0, ganhou: 0, acerto: 0, apostado: 0, lucro: 0, roi: 0 };
    g.resolvidas++;
    g.apostado += a.valor;
    if (a.status === "ganhou") { g.ganhou++; g.lucro += Math.round(a.valor * a.odd) - a.valor; } else g.lucro -= a.valor;
    grupos.set(tipo, g);
  }
  return [...grupos.values()].map((g) => ({
    ...g, acerto: Math.round(g.ganhou / g.resolvidas * 1000) / 10, roi: g.apostado ? Math.round(g.lucro / g.apostado * 1000) / 10 : 0,
  })).sort((a, b) => b.lucro - a.lucro);
}
