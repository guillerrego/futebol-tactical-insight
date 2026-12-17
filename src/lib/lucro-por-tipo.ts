// Lucro e ROI das apostas da NBA separados por tipo de mercado. Regras puras, usadas no navegador.

import { RE_ESTAT_NBA } from "./nba-liquidacao";

export type TipoMercadoNBA = "Jogador · pontos" | "Jogador · rebotes" | "Jogador · assistências" | "Jogador · cestas de 3" | "Jogador · combinados"
  | "Pontos do time" | "Total do jogo" | "Vencedor" | "Handicap" | "Múltiplas" | "Outros";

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
  if (/^handicap /i.test(m)) return "Handicap";
  return "Outros";
}

export type LinhaLucroTipo = { tipo: string; resolvidas: number; ganhou: number; acerto: number; apostado: number; lucro: number; roi: number };

/**
 * Agrupa apostas resolvidas (ganhou/perdeu; anuladas e pendentes ficam de fora) por tipo.
 * Valores em centavos. Ordena do maior lucro para o menor, para o que dá prejuízo ficar no fim.
 */
export function lucroPorTipoNBA(apostas: ApostaTipo[]): LinhaLucroTipo[] {
  return lucroPorTipo(apostas, tipoMercadoNBA);
}

type ApostaTipo = { mercado: string; pernas?: unknown; odd: number; valor: number; status: string };

/** Mesmo agrupamento com outra regra de tipo (futebol). */
export function lucroPorTipo(apostas: ApostaTipo[], classificar: (mercado: string, pernas?: unknown) => string): LinhaLucroTipo[] {
  const grupos = new Map<string, LinhaLucroTipo>();
  for (const a of apostas) {
    if (a.status !== "ganhou" && a.status !== "perdeu") continue;
    const tipo = classificar(a.mercado, a.pernas);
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

/**
 * Tipo do mercado de futebol pelo nome que o app gera (o mesmo da conferência automática). Sem os nomes dos
 * times: "Flamengo ou empate" é chance dupla, "Flamengo: Mais de 0.5 gols" é gols de time.
 */
export function tipoMercadoFutebol(mercado: string, pernas?: unknown): string {
  if (Array.isArray(pernas) && pernas.length > 1) return "Múltiplas";
  const m = mercado.trim();
  if (/^1º tempo: /.test(m)) return "Gols no 1º tempo";
  if (/^2º tempo: /.test(m)) return "Gols no 2º tempo";
  if (/^Escanteios: /.test(m)) return "Escanteios";
  if (/^Cartões: /.test(m)) return "Cartões";
  if (/^.+: (Mais|Menos) de [\d.]+ gols$/.test(m)) return "Gols de time";
  if (/^Mais de [\d.]+ gols$/.test(m)) return "Gols do jogo · mais de";
  if (/^Menos de [\d.]+ gols$/.test(m)) return "Gols do jogo · menos de";
  if (/^Ambos marcam/i.test(m)) return "Ambos marcam";
  if (/^Vitória /.test(m)) return "Vitória";
  if (m === "Empate") return "Empate";
  if (/ ou empate$/.test(m) || /\(sem empate\)$/.test(m)) return "Chance dupla";
  if (/^Handicap /.test(m)) return "Handicap";
  if (/ (não )?marca( 2\+)?$/.test(m)) return "Time marca / não marca";
  return "Outros";
}
