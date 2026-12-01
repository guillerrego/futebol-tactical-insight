// Mercados de jogadores da NBA calculados com as estatísticas da temporada (boxscores da ESPN).
// Regras puras, sem rede: o servidor junta os dados e estas funções calculam as chances.

export type LinhaJogadorNBA = { jogo: string; hora: string; min: number; pts: number; reb: number; ast: number; tres: number };
export type BoxscoreCompactoNBA = { id: string; hora: string; times: Record<string, { id: string; nome: string; linha: LinhaJogadorNBA }[]> };
export type JogadorTemporadaNBA = { id: string; nome: string; timeId: string; time: string; jogos: LinhaJogadorNBA[] };
export type DesfalqueJogadorNBA = { id: string; confirmado: boolean };

export type EstatNBA = "pts" | "reb" | "ast" | "tres";
export const ESTATS_NBA: Record<EstatNBA, { nome: string; linhas: number[] }> = {
  pts: { nome: "pontos", linhas: [10, 12, 15, 18, 20, 22, 25, 28, 30, 35] },
  reb: { nome: "rebotes", linhas: [4, 5, 6, 8, 10, 12, 14] },
  ast: { nome: "assistências", linhas: [3, 4, 5, 6, 8, 10, 12] },
  tres: { nome: "cestas de 3", linhas: [1, 2, 3, 4, 5] },
};
/** Chance mínima para um mercado de jogador aparecer. */
export const LIMITE_JOGADOR_NBA = 80;
/** Jogos mínimos do jogador na amostra e tamanho da janela de forma recente. */
export const MIN_JOGOS_JOGADOR_NBA = 8;
export const ULTIMOS_JOGADOR_NBA = 10;

export type MercadoJogadorNBA = {
  jogadorId: string; jogador: string; time: string; estat: EstatNBA; linha: number; nome: string; prob: number;
  temporada: { acertos: number; jogos: number }; ultimos: { acertos: number; jogos: number }; media: number; duvida: boolean;
  /**
   * Comparação: 70% da média ajustada à minutagem esperada (média dos últimos 5 jogos) e quantas vezes
   * o jogador bateu essa linha nos jogos em que teve minutagem parecida.
   */
  setenta: {
    linha: number; prob: number; temporada: { acertos: number; jogos: number }; ultimos: { acertos: number; jogos: number };
    minutos: number; mediaAjustada: number; faixa: [number, number]; amostraPequena: boolean;
  };
};

/** Jogos com minutagem parecida com a esperada: diferença de até 15% (mínimo 4 minutos). */
export function faixaMinutosNBA(esperado: number): [number, number] {
  const folga = Math.max(4, esperado * 0.15);
  return [Math.max(0, Math.round(esperado - folga)), Math.round(esperado + folga)];
}

/** Linha de 70% da média cruzada com a minutagem: produção por minuto na temporada × minutos esperados. */
export function setentaPorMinutagemNBA(jogos: LinhaJogadorNBA[], estat: EstatNBA): MercadoJogadorNBA["setenta"] {
  const minutos = jogos.slice(0, 5).reduce((s, l) => s + l.min, 0) / Math.max(1, Math.min(5, jogos.length));
  const totalMin = jogos.reduce((s, l) => s + l.min, 0);
  const porMinuto = totalMin > 0 ? jogos.reduce((s, l) => s + l[estat], 0) / totalMin : 0;
  const mediaAjustada = porMinuto * minutos;
  const linha = linhaSetentaPorCentoNBA(mediaAjustada);
  const faixa = faixaMinutosNBA(minutos);
  const parecidos = jogos.filter((l) => l.min >= faixa[0] && l.min <= faixa[1]);
  const amostraPequena = parecidos.length < 5;
  const c = chanceJogadorNBA(amostraPequena ? jogos : parecidos, estat, linha);
  return { linha, ...c, minutos: Math.round(minutos * 10) / 10, mediaAjustada: Math.round(mediaAjustada * 10) / 10, faixa, amostraPequena };
}

/** Linha "N+" equivalente a 70% da média (arredondada para cima, mínimo 1). */
export function linhaSetentaPorCentoNBA(media: number): number {
  return Math.max(1, Math.ceil(media * 0.7 - 1e-9));
}

const numero = (v: string | undefined) => { const n = Number.parseFloat(v ?? ""); return Number.isFinite(n) ? n : 0; };

type SummaryESPN = { boxscore?: { players?: { team?: { id?: string; displayName?: string }; statistics?: { names?: string[]; athletes?: { athlete?: { id?: string; displayName?: string }; didNotPlay?: boolean; stats?: string[] }[] }[] }[] } };

/** Extrai do boxscore da ESPN só o que o cálculo usa (minutos, pontos, rebotes, assistências e cestas de 3). */
export function compactarBoxscoreNBA(j: unknown, id: string, hora: string): BoxscoreCompactoNBA {
  const times: BoxscoreCompactoNBA["times"] = {};
  for (const t of (j as SummaryESPN)?.boxscore?.players ?? []) {
    const timeId = t.team?.id;
    if (!timeId) continue;
    const lista: BoxscoreCompactoNBA["times"][string] = [];
    for (const s of t.statistics ?? []) {
      const n = s.names ?? [];
      const i = (k: string) => n.indexOf(k);
      const [iMin, iPts, iReb, iAst, i3] = [i("MIN"), i("PTS"), i("REB"), i("AST"), i("3PT")];
      if (iMin < 0 || iPts < 0) continue;
      for (const a of s.athletes ?? []) {
        const min = numero(a.stats?.[iMin]);
        if (a.didNotPlay || !a.athlete?.id || min <= 0) continue;
        lista.push({ id: a.athlete.id, nome: a.athlete.displayName ?? "Jogador", linha: {
          jogo: id, hora, min, pts: numero(a.stats?.[iPts]), reb: iReb >= 0 ? numero(a.stats?.[iReb]) : 0,
          ast: iAst >= 0 ? numero(a.stats?.[iAst]) : 0, tres: i3 >= 0 ? numero(a.stats?.[i3]?.split("-")[0]) : 0,
        } });
      }
    }
    times[timeId] = lista;
  }
  return { id, hora, times };
}

/** Junta os jogos da temporada de um time por jogador (do jogo mais recente para o mais antigo). */
export function jogadoresDoTime(boxscores: BoxscoreCompactoNBA[], timeId: string, time: string): JogadorTemporadaNBA[] {
  const mapa = new Map<string, JogadorTemporadaNBA>();
  for (const b of [...boxscores].sort((x, y) => y.hora.localeCompare(x.hora))) {
    for (const p of b.times[timeId] ?? []) {
      const j = mapa.get(p.id) ?? { id: p.id, nome: p.nome, timeId, time, jogos: [] };
      j.jogos.push(p.linha);
      mapa.set(p.id, j);
    }
  }
  return [...mapa.values()];
}

/** Chance de o jogador fazer `linha` ou mais: metade temporada, metade últimos 10 jogos, ambas suavizadas. */
export function chanceJogadorNBA(jogos: LinhaJogadorNBA[], estat: EstatNBA, linha: number) {
  const bate = (l: LinhaJogadorNBA) => l[estat] >= linha;
  const recentes = jogos.slice(0, ULTIMOS_JOGADOR_NBA);
  const temporada = { acertos: jogos.filter(bate).length, jogos: jogos.length };
  const ultimos = { acertos: recentes.filter(bate).length, jogos: recentes.length };
  // Suavização (acertos + 1) / (jogos + 2): poucos jogos nunca viram 100%.
  const s = (temporada.acertos + 1) / (temporada.jogos + 2);
  const u = (ultimos.acertos + 1) / (ultimos.jogos + 2);
  return { prob: Math.round((s + u) * 50 * 10) / 10, temporada, ultimos };
}

/**
 * Mercados de jogador com chance de LIMITE_JOGADOR_NBA% ou mais. Para cada jogador e estatística,
 * fica só a linha mais alta que passa do limite. Ficam de fora: desfalques confirmados, quem tem menos de
 * MIN_JOGOS_JOGADOR_NBA jogos, quem não jogou pelo menos 3 dos últimos 5 jogos do time e quem joga menos de 15 minutos.
 */
export function mercadosJogadoresNBA(
  jogadores: JogadorTemporadaNBA[], desfalques: DesfalqueJogadorNBA[], ultimosJogosDoTime: Record<string, string[]>,
): MercadoJogadorNBA[] {
  const out: MercadoJogadorNBA[] = [];
  for (const j of jogadores) {
    const d = desfalques.find((x) => x.id === j.id);
    if (d?.confirmado || j.jogos.length < MIN_JOGOS_JOGADOR_NBA) continue;
    const ultimos5 = ultimosJogosDoTime[j.timeId] ?? [];
    const recentes = j.jogos.filter((l) => ultimos5.includes(l.jogo));
    if (recentes.length < 3) continue;
    if (recentes.reduce((s, l) => s + l.min, 0) / recentes.length < 15) continue;
    for (const estat of Object.keys(ESTATS_NBA) as EstatNBA[]) {
      const { nome, linhas } = ESTATS_NBA[estat];
      let melhor: MercadoJogadorNBA | undefined;
      for (const linha of linhas) {
        const c = chanceJogadorNBA(j.jogos, estat, linha);
        if (c.prob < LIMITE_JOGADOR_NBA) break;
        melhor = { jogadorId: j.id, jogador: j.nome, time: j.time, estat, linha, nome: `${linha}+ ${nome}`, prob: c.prob,
          temporada: c.temporada, ultimos: c.ultimos, media: Math.round(j.jogos.reduce((s, l) => s + l[estat], 0) / j.jogos.length * 10) / 10, duvida: Boolean(d),
          setenta: setentaPorMinutagemNBA(j.jogos, estat) };
      }
      if (melhor) out.push(melhor);
    }
  }
  return out.sort((a, b) => b.prob - a.prob || b.linha - a.linha);
}

/** Palpite de jogador guardado antes do início do jogo, para o histórico de acertos. */
export type PalpiteJogadorNBA = {
  id: string; data: string; hora: string; jogo: string; jogadorId: string; jogador: string; time: string;
  estat: EstatNBA; linha: number; nome: string; prob: number;
};
export type PalpiteJogadorNBAConferido = PalpiteJogadorNBA & { valor?: number; ok?: boolean; devolucao?: boolean };

export const chavePalpiteJogadorNBA = (p: Pick<PalpiteJogadorNBA, "id" | "jogadorId" | "estat">) => `nba-jogador:${p.id}:${p.jogadorId}:${p.estat}`;

export function palpitesJogadoresNBA(mercados: MercadoJogadorNBA[], jogo: { id: string; hora: string; casa: string; fora: string }): PalpiteJogadorNBA[] {
  const data = new Date(Date.parse(jogo.hora) - 3 * 3600_000).toISOString().slice(0, 10);
  return mercados.map((m) => ({ id: jogo.id, data, hora: jogo.hora, jogo: `${jogo.fora} @ ${jogo.casa}`, jogadorId: m.jogadorId,
    jogador: m.jogador, time: m.time, estat: m.estat, linha: m.linha, nome: m.nome, prob: m.prob }));
}

/** Confere com o boxscore final: jogador que não entrou em quadra é devolução (não conta na taxa). */
export function conferirPalpiteJogadorNBA(p: PalpiteJogadorNBA, box: BoxscoreCompactoNBA): PalpiteJogadorNBAConferido {
  const l = Object.values(box.times).flat().find((x) => x.id === p.jogadorId)?.linha;
  if (!l) return { ...p, devolucao: true };
  const valor = l[p.estat];
  return { ...p, valor, ok: valor >= p.linha };
}
