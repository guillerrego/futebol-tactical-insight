// "Forma nos 2 últimos jogos": para cada principal jogador, o mercado em que ele mais se destacou nos 2 últimos
// jogos e que tem boa chance de bater hoje. Regras puras, sem rede.
import { amostraJogadorNBA, chanceJogadorNBA, ESTATS_NBA, valorEstatNBA, type ContextoTimeNBA, type EstatNBA, type JogadorTemporadaNBA } from "./nba-jogadores";
import { oddEstimadaNBA } from "./nba-multipla";

/** Principais jogadores: 24+ minutos nos últimos 5 jogos e jogou 15+ minutos nos 2 últimos. */
export const MINUTOS_2J = 24, MIN_JOGO_2J = 15, CHANCE_MIN_2J = 55;
/** Média dos 2 últimos pelo menos 10% acima da média da temporada. */
export const DESTAQUE_MIN_2J = 1.1;
const MINIMO: Record<EstatNBA, number> = { pts: 10, reb: 4, ast: 3, tres: 1, pr: 15, pa: 15, ra: 6, pra: 20 };

export type Destaque2J = { eventoId: string; hora: string; jogo: string; jogadorId: string; jogador: string; time: string;
  estat: EstatNBA; mercado: string; linha: number; ultimos: [number, number]; mediaTemporada: number;
  /** Média dos 2 últimos ÷ média da temporada (1,30 = 30% acima). */
  destaque: number; prob: number; oddEstimada: number };

/**
 * Para cada estatística em que a média dos 2 últimos jogos passou 10%+ da média dele: linha = a maior linha usual
 * que ele passou NOS DOIS últimos jogos e que ainda tem 55%+ de chance hoje pelo modelo do app (temporada + últimos 10, ajustado ao adversário, jogo seguido e lavada). Fica o mercado com
 * melhor nota = chance + 25 × (destaque − 1), com chance mínima de 55%.
 */
export function destaquesDoisJogosNBA(jogo: { id: string; hora: string; casa: string; fora: string }, jogadores: JogadorTemporadaNBA[],
  contexto: Record<string, ContextoTimeNBA>, elegiveis: Map<string, boolean>): Destaque2J[] {
  const out: Destaque2J[] = [];
  for (const j of jogadores) {
    if (elegiveis.get(j.id) !== false || j.jogos.length < 3) continue;
    const ult5 = j.jogos.slice(0, 5);
    const minutos = ult5.reduce((s, l) => s + l.min, 0) / ult5.length;
    const [a, b] = j.jogos;
    if (minutos < MINUTOS_2J || !a || !b || a.min < MIN_JOGO_2J || b.min < MIN_JOGO_2J) continue;
    const ctx = contexto[j.timeId];
    const { amostra, fatorBase } = amostraJogadorNBA(j, minutos, ctx);
    let melhor: (Destaque2J & { nota: number }) | null = null;
    for (const estat of Object.keys(ESTATS_NBA) as EstatNBA[]) {
      const v1 = valorEstatNBA(a, estat), v2 = valorEstatNBA(b, estat);
      const media = j.jogos.reduce((s, l) => s + valorEstatNBA(l, estat), 0) / j.jogos.length;
      const destaque = media > 0 ? Math.round((v1 + v2) / 2 / media * 100) / 100 : 1;
      if (destaque < DESTAQUE_MIN_2J) continue; // não passou do normal: não é destaque
      // A maior linha usual que ele bateu nos dois jogos e que ainda tem 55%+ de chance hoje.
      const fator = fatorBase * (ctx?.fator[estat] ?? 1);
      let linha: number | undefined, prob = 0;
      for (const l of [...ESTATS_NBA[estat].linhas].reverse()) {
        if (l > Math.min(v1, v2) || l < MINIMO[estat]) continue;
        const c = chanceJogadorNBA(amostra, estat, l, fator).prob;
        if (c >= CHANCE_MIN_2J) { linha = l; prob = c; break; }
      }
      if (linha === undefined) continue;
      const nota = prob + 25 * (Math.min(destaque, 2) - 1);
      if (!melhor || nota > melhor.nota) melhor = { eventoId: jogo.id, hora: jogo.hora, jogo: `${jogo.fora} @ ${jogo.casa}`, jogadorId: j.id, jogador: j.nome, time: j.time,
        estat, mercado: `${linha}+ ${ESTATS_NBA[estat].nome}`, linha, ultimos: [v1, v2], mediaTemporada: Math.round(media * 10) / 10, destaque, prob, oddEstimada: oddEstimadaNBA(prob), nota };
    }
    if (melhor) { const { nota: _n, ...d } = melhor; out.push(d); }
  }
  return out.sort((x, y) => y.prob - x.prob || y.destaque - x.destaque);
}
