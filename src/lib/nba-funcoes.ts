import type { EstatNBA } from "./nba-jogadores";

/**
 * Função de cada jogador (pedido do usuário): posição do elenco da ESPN e o que ele faz de melhor, para os palpites
 * de jogadores ficarem só nos mercados da especialidade dele.
 */
export type HabilidadeNBA = "pts" | "reb" | "ast" | "tres";
export const NOME_HABILIDADE_NBA: Record<HabilidadeNBA, string> = { pts: "pontuador", reb: "reboteiro", ast: "passador", tres: "chutador de 3" };
/** Média de um jogador de rotação (20+ min) na NBA por jogo: referência para "acima do normal". */
export const REFERENCIA_NBA: Record<HabilidadeNBA, number> = { pts: 14, reb: 5.5, ast: 3.5, tres: 1.6 };
/** A segunda habilidade conta se for 15%+ acima da referência e pelo menos 75% da primeira. */
export const SEGUNDA_MIN_NBA = 1.15, SEGUNDA_PROPORCAO_NBA = 0.75;

const POSICOES: Record<string, string> = { PG: "Armador", SG: "Ala-armador", SF: "Ala", PF: "Ala-pivô", C: "Pivô", G: "Armador", F: "Ala", "G-F": "Ala-armador", "F-C": "Ala-pivô", "F-G": "Ala", "C-F": "Pivô" };
export const posicaoPT = (abrev: string | undefined) => (abrev ? POSICOES[abrev.toUpperCase()] ?? abrev : undefined);

export type FuncaoNBA = { habilidades: HabilidadeNBA[]; rotulo: string; estats: EstatNBA[]; posicao?: string };

/** Especialidade pela média do jogador comparada com a referência; mercados liberados = os dela e a combinação delas. */
export function funcaoJogadorNBA(jogos: { pts: number; reb: number; ast: number; tres: number; min: number }[], posicao?: string): FuncaoNBA | null {
  const js = jogos.filter((g) => g.min > 0);
  if (js.length < 3) return null;
  const media = (k: HabilidadeNBA) => js.reduce((s, g) => s + g[k], 0) / js.length;
  const r = (Object.keys(REFERENCIA_NBA) as HabilidadeNBA[]).map((k) => ({ k, r: media(k) / REFERENCIA_NBA[k] })).sort((a, b) => b.r - a.r);
  const habilidades: HabilidadeNBA[] = [r[0]!.k];
  if (r[1] && r[1].r >= SEGUNDA_MIN_NBA && r[1].r >= r[0]!.r * SEGUNDA_PROPORCAO_NBA) habilidades.push(r[1].k);
  const tem = (k: HabilidadeNBA) => habilidades.includes(k);
  const estats: EstatNBA[] = [...habilidades];
  if (tem("pts") && tem("reb")) estats.push("pr");
  if (tem("pts") && tem("ast")) estats.push("pa");
  if (tem("reb") && tem("ast")) estats.push("ra");
  // Chutador de 3 também é pontuador: libera pontos junto.
  if (tem("tres") && !tem("pts")) estats.push("pts");
  const rotulo = habilidades.map((k) => NOME_HABILIDADE_NBA[k]).join(" e ");
  return { habilidades, rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1), estats, ...(posicao ? { posicao } : {}) };
}
