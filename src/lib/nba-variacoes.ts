import { chanceMais, totalPrevisto, type JogoNBA } from "./nba";
import { AMOSTRA_NBA, type PartidaRecenteNBA } from "./nba-historico";
import { mesmoTime } from "./odds-99play";
import { PROB_MINIMA_TOTAL_NBA, type TotalNBA99 } from "./odds-99play-nba";
import type { PalpiteNBA } from "./nba-palpites";

export function frequenciaTotalNBA(partidas: PartidaRecenteNBA[], linha: number, sentido: "mais" | "menos") {
  const amostra = partidas.slice(0, AMOSTRA_NBA);
  return {
    jogos: amostra.length,
    acertos: amostra.filter((p) => sentido === "mais" ? p.feitos + p.sofridos > linha : p.feitos + p.sofridos < linha).length,
    devolucoes: amostra.filter((p) => p.feitos + p.sofridos === linha).length,
  };
}

/** Alternative lines are compared independently of the principal pick. */
export function compararVariacoesNBA(jogos: JogoNBA[], totais: TotalNBA99[], agora: number) {
  return jogos.flatMap((j) => {
    if (j.encerrado || j.casa.placar !== undefined || j.fora.placar !== undefined || !(Date.parse(j.hora) > agora)) return [];
    const a = j.casa.historico, b = j.fora.historico;
    if (!a || !b || a.geral.jogos < 3 || b.geral.jogos < 3) return [];
    const t = totais.find((o) => (mesmoTime(o.casa, j.casa.nome) && mesmoTime(o.fora, j.fora.nome)) || (mesmoTime(o.casa, j.fora.nome) && mesmoTime(o.fora, j.casa.nome)));
    if (!t?.variacoes?.length) return [];
    const linhas = t.variacoes.filter((l) => Math.abs(l.linha - t.linha) <= 6).flatMap((l) => {
      // Integer totals return stakes on equality; neither side includes the push.
      const inteiro = Number.isInteger(l.linha);
      return (["mais", "menos"] as const).map((sentido) => {
        const p = sentido === "mais" ? chanceMais(j, l.linha + (inteiro ? 0.5 : 0)) : 1 - chanceMais(j, l.linha - (inteiro ? 0.5 : 0));
        return { linha: l.linha, sentido, odd: l[sentido], prob: p * 100, elegivel: p * 100 >= PROB_MINIMA_TOTAL_NBA,
          casa: frequenciaTotalNBA(a.partidas, l.linha, sentido), fora: frequenciaTotalNBA(b.partidas, l.linha, sentido) };
      });
    });
    return [{ id: j.id, hora: j.hora, eventoId: t.eventoId, casa: j.casa.nome, fora: j.fora.nome, previsto: totalPrevisto(j), principal: t.linha, linhas }];
  });
}

type ComparacaoNBA = ReturnType<typeof compararVariacoesNBA>[number];

/** A variação recomendada do jogo: a de maior chance entre as de 70% ou mais, fora a linha principal. */
export function melhorVariacaoNBA(c: ComparacaoNBA): ComparacaoNBA["linhas"][number] | undefined {
  let melhor: ComparacaoNBA["linhas"][number] | undefined;
  for (const l of c.linhas) if (l.elegivel && l.linha !== c.principal && (!melhor || l.prob > melhor.prob)) melhor = l;
  return melhor;
}

/** Um único palpite de variação por jogo: o de maior probabilidade. */
export function palpitesVariacoesNBA(comparacoes: ReturnType<typeof compararVariacoesNBA>): PalpiteNBA[] {
  return comparacoes.flatMap((c) => {
    const l = melhorVariacaoNBA(c);
    if (!l) return [];
    return [{
      id: c.id, hora: c.hora, data: new Date(Date.parse(c.hora) - 3 * 3600_000).toISOString().slice(0, 10),
      eventoId: c.eventoId, jogo: `${c.fora} @ ${c.casa}`, resultado: `${l.sentido === "mais" ? "Mais" : "Menos"} de ${l.linha} pontos`,
      linha: l.linha, prob: l.prob, odd: l.odd, tipo: "variacao" as const,
    }];
  });
}
