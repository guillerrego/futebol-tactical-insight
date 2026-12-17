// "Destaques dos jogadores": cruza minutos em quadra, o mercado em que cada jogador mais se destaca,
// volta de lesão/ausência e o que o adversário cede. Regras puras, sem rede.
import type { BoxscoreCompactoNBA, ContextoTimeNBA, EstatNBA, JogadorTemporadaNBA, MercadoJogadorNBA } from "./nba-jogadores";

/** Minutos médios mínimos nos últimos 5 jogos (titular com muitos minutos). */
export const MINUTOS_DESTAQUE_NBA = 28;
/** Minutos dos últimos 3 jogos abaixo de 85% da média da temporada = minutos em queda (restrição, lesão). */
export const QUEDA_MINUTOS_NBA = 0.85;
/** Adversário que segura a estatística mais que 2% abaixo da média tira o mercado. */
export const FATOR_ADVERSARIO_MINIMO_NBA = 0.98;
/** Acerto mínimo nos últimos jogos na linha indicada. */
export const ACERTO_RECENTE_NBA = 0.8;

export type DestaqueNBA = {
  jogadorId: string; jogador: string; time: string; estat: EstatNBA; linha: number; nome: string; prob: number;
  minutos: number; fatorAdv: number; ultimos: { acertos: number; jogos: number }; motivos: string[]; nota: number;
  /** Nota da partida (Game Score) dos últimos 5 jogos (do mais recente), média deles e da temporada e a tendência. */
  notas?: { ultimas: number[]; media5: number; temporada: number; tendencia: "alta" | "baixa" | "normal" };
  /** Valor nos últimos 10 jogos, para o gráfico de palitos. */
  grafico?: { valor: number; hora: string }[];
};
export type DadosDestaqueNBA = { jogadores: JogadorTemporadaNBA[]; box: Map<string, BoxscoreCompactoNBA>; contexto: Record<string, ContextoTimeNBA> };

const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/** Jogos seguidos que o jogador disputou desde a última ausência (nos 10 últimos jogos do time) e total de ausências. */
export function sequenciaDoJogadorNBA(j: JogadorTemporadaNBA, box: Map<string, BoxscoreCompactoNBA>) {
  const jogosTime = [...box.values()].filter((b) => (b.times[j.timeId]?.length ?? 0) > 0)
    .sort((a, b) => b.hora.localeCompare(a.hora)).slice(0, 10).map((b) => b.id);
  const jogou = new Set(j.jogos.map((l) => l.jogo));
  const primeiraFalta = jogosTime.findIndex((id) => !jogou.has(id));
  return { seguidos: primeiraFalta < 0 ? jogosTime.length : primeiraFalta, ausencias: jogosTime.filter((id) => !jogou.has(id)).length };
}

/**
 * Melhores mercados de jogadores de um jogo: só quem joga muitos minutos, sem queda de minutos, sem volta
 * recente de lesão/ausência, sem dúvida no boletim, sem jogo seguido nem risco de lavada; por jogador, o mercado
 * em que ele mais se destaca (chance + bônus quando o adversário cede aquela estatística). Do melhor para o pior.
 */
export function destaquesDoJogoNBA(mercados: MercadoJogadorNBA[], d: DadosDestaqueNBA): DestaqueNBA[] {
  const out: DestaqueNBA[] = [];
  for (const j of d.jogadores) {
    const meus = mercados.filter((m) => m.jogadorId === j.id && !m.duvida);
    if (!meus.length) continue;
    const ctx = d.contexto[j.timeId];
    if (ctx?.b2b || ctx?.lavada) continue;
    const minutos = media(j.jogos.slice(0, 5).map((l) => l.min));
    if (minutos < MINUTOS_DESTAQUE_NBA) continue;
    if (media(j.jogos.slice(0, 3).map((l) => l.min)) < media(j.jogos.map((l) => l.min)) * QUEDA_MINUTOS_NBA) continue;
    const { seguidos, ausencias } = sequenciaDoJogadorNBA(j, d.box);
    // Não jogou o último jogo, ou voltou há 3 jogos ou menos depois de 2+ ausências: ritmo e minutos incertos.
    if (seguidos === 0 || (ausencias >= 2 && seguidos <= 3)) continue;
    let melhor: DestaqueNBA | null = null;
    for (const m of meus) {
      const fatorAdv = ctx?.fator[m.estat] ?? 1;
      if (fatorAdv < FATOR_ADVERSARIO_MINIMO_NBA) continue;
      if (!m.ultimos.jogos || m.ultimos.acertos / m.ultimos.jogos < ACERTO_RECENTE_NBA) continue;
      const nota = Math.round((m.prob + (fatorAdv - 1) * 50) * 10) / 10;
      if (melhor && melhor.nota >= nota) continue;
      const estatNome = m.nome.replace(/^\d+\+\s*/, "");
      const motivos = [
        `${Math.round(minutos)} min por jogo`,
        fatorAdv >= 1.03 ? `adversário cede +${Math.round((fatorAdv - 1) * 100)}% de ${estatNome}` : "adversário na média",
        `bateu ${m.ultimos.acertos}/${m.ultimos.jogos} nos últimos jogos`,
        ausencias ? `${seguidos} jogos seguidos desde a última ausência` : "sem ausências recentes",
      ];
      const ultimas = j.jogos.filter((l) => l.nota !== undefined && l.min > 0).slice(0, 5).map((l) => l.nota!);
      melhor = { jogadorId: j.id, jogador: m.jogador, time: m.time, estat: m.estat, linha: m.linha, nome: m.nome, prob: m.prob,
        minutos: Math.round(minutos * 10) / 10, fatorAdv, ultimos: m.ultimos, motivos, nota,
        ...(m.nota && ultimas.length ? { notas: { ultimas, media5: m.nota.media5, temporada: m.nota.temporada, tendencia: m.nota.tendencia } } : {}), ...(m.grafico ? { grafico: m.grafico } : {}) };
    }
    if (melhor) out.push(melhor);
  }
  return out.sort((a, b) => b.nota - a.nota);
}

/** As melhores do dia: no máximo `porJogo` por jogo e `max` no total, maior nota primeiro. */
export function melhoresDestaquesNBA<T extends { nota: number }, J>(porJogo: { jogo: J; destaques: T[] }[], max = 6, limiteJogo = 2) {
  return porJogo.flatMap(({ jogo, destaques }) => destaques.slice(0, limiteJogo).map((d) => ({ ...d, jogo })))
    .sort((a, b) => b.nota - a.nota).slice(0, max);
}
