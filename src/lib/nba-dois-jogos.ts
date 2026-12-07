// "Forma nos últimos N jogos" (2, 3, 5 ou 10): para cada principal jogador, o mercado em que ele mais se destacou
// nesses jogos e que tem boa chance de bater hoje. Regras puras, sem rede.
import { amostraJogadorNBA, chanceJogadorNBA, ESTATS_NBA, valorEstatNBA, type ContextoTimeNBA, type EstatNBA, type JogadorTemporadaNBA } from "./nba-jogadores";
import { oddEstimadaNBA } from "./nba-multipla";
import type { PalpiteJogadorNBA } from "./nba-jogadores";

export const JANELAS_NJ = [1, 2, 3, 5, 10] as const;
export type JanelaNJ = (typeof JANELAS_NJ)[number];
/** Principais jogadores: 24+ minutos de média nos últimos N jogos e 15+ minutos no último. */
export const MINUTOS_2J = 24, MIN_JOGO_2J = 15, CHANCE_MIN_2J = 55;
/** Média dos últimos N pelo menos 10% acima da média da temporada. */
export const DESTAQUE_MIN_2J = 1.1;
const MINIMO: Record<EstatNBA, number> = { pts: 10, reb: 4, ast: 3, tres: 1, pr: 15, pa: 15, ra: 6, pra: 20 };

/** Quantos dos N jogos a linha precisa ter batido: todos até 3 jogos; 4 de 5; 8 de 10. */
export const batidasNecessarias = (n: number) => (n <= 3 ? n : Math.ceil(n * 0.8));

export type Destaque2J = { eventoId: string; hora: string; jogo: string; jogadorId: string; jogador: string; time: string;
  estat: EstatNBA; mercado: string; linha: number;
  /** O que fez em cada um dos últimos N jogos (do mais recente para o mais antigo). */
  ultimos: number[]; mediaUltimos: number; mediaTemporada: number;
  /** Em quantos dos últimos N passou da linha. */
  bateu: number;
  /** Média dos últimos N ÷ média da temporada (1,30 = 30% acima). */
  destaque: number; prob: number; oddEstimada: number;
  /** Médias do jogador na temporada (pontos, rebotes, assistências, cestas de 3, minutos). */
  temporada: { pts: number; reb: number; ast: number; tres: number; min: number; jogos: number } };

/**
 * Para cada estatística em que a média dos últimos N jogos passou 10%+ da média dele: linha = a maior linha usual que
 * ele passou em todos (até 3 jogos) ou quase todos (4 de 5, 8 de 10) e que ainda tem 55%+ de chance hoje pelo modelo
 * do app (temporada + últimos 10, ajustado ao adversário, jogo seguido e lavada). Fica o mercado com melhor
 * nota = chance + 25 × (destaque − 1).
 */
export function destaquesDoisJogosNBA(jogo: { id: string; hora: string; casa: string; fora: string }, jogadores: JogadorTemporadaNBA[],
  contexto: Record<string, ContextoTimeNBA>, elegiveis: Map<string, boolean>, n: number = 2): Destaque2J[] {
  const out: Destaque2J[] = [];
  for (const j of jogadores) {
    if (elegiveis.get(j.id) !== false || j.jogos.length < n + 1) continue;
    const ult = j.jogos.slice(0, n);
    const minutos = ult.reduce((s, l) => s + l.min, 0) / ult.length;
    if (minutos < MINUTOS_2J || (ult[0]?.min ?? 0) < MIN_JOGO_2J || (n <= 3 && ult.some((l) => l.min < MIN_JOGO_2J))) continue;
    const minutos5 = j.jogos.slice(0, 5).reduce((s, l) => s + l.min, 0) / Math.min(5, j.jogos.length);
    const ctx = contexto[j.timeId];
    const { amostra, fatorBase } = amostraJogadorNBA(j, minutos5, ctx);
    const precisa = batidasNecessarias(n);
    let melhor: (Destaque2J & { nota: number }) | null = null;
    for (const estat of Object.keys(ESTATS_NBA) as EstatNBA[]) {
      const vals = ult.map((l) => valorEstatNBA(l, estat));
      const mediaUlt = vals.reduce((s, v) => s + v, 0) / n;
      const media = j.jogos.reduce((s, l) => s + valorEstatNBA(l, estat), 0) / j.jogos.length;
      const destaque = media > 0 ? Math.round(mediaUlt / media * 100) / 100 : 1;
      if (destaque < DESTAQUE_MIN_2J) continue; // não passou do normal: não é destaque
      const fator = fatorBase * (ctx?.fator[estat] ?? 1);
      let linha: number | undefined, prob = 0, bateu = 0;
      for (const l of [...ESTATS_NBA[estat].linhas].reverse()) {
        if (l < MINIMO[estat]) continue;
        const b = vals.filter((v) => v >= l).length;
        if (b < precisa) continue;
        const c = chanceJogadorNBA(amostra, estat, l, fator).prob;
        if (c >= CHANCE_MIN_2J) { linha = l; prob = c; bateu = b; break; }
      }
      if (linha === undefined) continue;
      const nota = prob + 25 * (Math.min(destaque, 2) - 1);
      if (!melhor || nota > melhor.nota) melhor = { eventoId: jogo.id, hora: jogo.hora, jogo: `${jogo.fora} @ ${jogo.casa}`, jogadorId: j.id, jogador: j.nome, time: j.time,
        estat, mercado: `${linha}+ ${ESTATS_NBA[estat].nome}`, linha, ultimos: vals, mediaUltimos: Math.round(mediaUlt * 10) / 10,
        mediaTemporada: Math.round(media * 10) / 10, bateu, destaque, prob, oddEstimada: oddEstimadaNBA(prob), temporada: mediasTemporada(j), nota };
    }
    if (melhor) { const { nota: _n, ...d } = melhor; out.push(d); }
  }
  return out.sort((x, y) => y.prob - x.prob || y.destaque - x.destaque);
}

/** Médias do jogador em todos os jogos da temporada que o app tem. */
export function mediasTemporada(j: JogadorTemporadaNBA) {
  const n = Math.max(1, j.jogos.length);
  const m = (f: (l: JogadorTemporadaNBA["jogos"][number]) => number) => Math.round(j.jogos.reduce((s, l) => s + f(l), 0) / n * 10) / 10;
  return { pts: m((l) => l.pts), reb: m((l) => l.reb), ast: m((l) => l.ast), tres: m((l) => l.tres), min: m((l) => l.min), jogos: j.jogos.length };
}

/** Palpite da "Forma no último jogo" guardado para as estatísticas (mesmo formato dos palpites de jogadores + extras). */
export type PalpiteFormaNBA = PalpiteJogadorNBA & { destaque: number; ultimos: number[]; mediaTemporada: number; oddEstimada: number };
export const chavePalpiteFormaNBA = (d: Pick<Destaque2J, "eventoId" | "jogadorId">) => `nba-forma:${d.eventoId}:${d.jogadorId}`;
export function palpiteFormaNBA(d: Destaque2J): PalpiteFormaNBA {
  return { id: d.eventoId, data: new Date(Date.parse(d.hora) - 3 * 3600_000).toISOString().slice(0, 10), hora: d.hora, jogo: d.jogo,
    jogadorId: d.jogadorId, jogador: d.jogador, time: d.time, estat: d.estat, linha: d.linha, nome: d.mercado, prob: d.prob,
    destaque: d.destaque, ultimos: d.ultimos, mediaTemporada: d.mediaTemporada, oddEstimada: d.oddEstimada };
}

/** Faixas de "quanto passou da média" no último jogo, para ver se destaque maior acerta mais. */
export const FAIXAS_DESTAQUE = [{ nome: "+10% a +30%", min: 1.1, max: 1.3 }, { nome: "+30% a +60%", min: 1.3, max: 1.6 }, { nome: "+60% ou mais", min: 1.6, max: Infinity }] as const;

/** Estatísticas da forma: acerto × chance prometida, lucro pela odd estimada (1 unidade cada) e acerto por faixa de destaque. */
export function resumoFormaNBA(lista: (Partial<PalpiteFormaNBA> & { prob: number; ok?: boolean; devolucao?: boolean })[]) {
  const conf = lista.filter((p) => p.ok !== undefined && !p.devolucao);
  const acertos = conf.filter((p) => p.ok).length;
  const media = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length * 10) / 10 : null);
  const comOdd = conf.filter((p) => p.oddEstimada && p.oddEstimada > 1);
  const lucro = Math.round(comOdd.reduce((s, p) => s + (p.ok ? p.oddEstimada! - 1 : -1), 0) * 100) / 100;
  return {
    palpites: conf.length, acertos, taxa: conf.length ? Math.round(acertos / conf.length * 1000) / 10 : null, chanceMedia: media(conf.map((p) => p.prob)),
    oddMedia: media(comOdd.map((p) => p.oddEstimada!)), lucro, roi: comOdd.length ? Math.round(lucro / comOdd.length * 1000) / 10 : null,
    pendentes: lista.filter((p) => p.ok === undefined && !p.devolucao).length, devolucoes: lista.filter((p) => p.devolucao).length,
    porFaixa: FAIXAS_DESTAQUE.map((f) => {
      const ps = conf.filter((p) => (p.destaque ?? 0) >= f.min && (p.destaque ?? 0) < f.max);
      return { nome: f.nome, palpites: ps.length, acertos: ps.filter((p) => p.ok).length, taxa: ps.length ? Math.round(ps.filter((p) => p.ok).length / ps.length * 1000) / 10 : null };
    }),
  };
}
