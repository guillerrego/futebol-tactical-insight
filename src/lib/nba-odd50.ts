// Múltipla odd ~50 da NBA: principais jogadores (mais minutos) de cada time, linha = o que cada um fez no
// último jogo ("repetir o último jogo"), só mercados de odd alta (chance 35–65%). Regras puras, sem rede.
import { amostraJogadorNBA, chanceJogadorNBA, ESTATS_NBA, valorEstatNBA, type ContextoTimeNBA, type EstatNBA, type JogadorTemporadaNBA } from "./nba-jogadores";
import { oddEstimadaNBA, oddJustaNBA, resumirMultiplaNBA, type JogoMultiplaNBA, type MultiplaNBA, type PernaMultiplaNBA } from "./nba-multipla";

export const ODD_ALVO_50 = 50, ODD_MIN_50 = 40, ODD_MAX_50 = 65;
/** "Odd alta" por perna: chance entre 35% e 65% (odd estimada ~1,45 a ~2,65). */
export const PROB_MIN_50 = 35, PROB_MAX_50 = 65;
/** Principais jogadores: 30+ minutos nos últimos 5 jogos, até 3 por time. */
export const MINUTOS_50 = 30, POR_TIME_50 = 3, POR_JOGO_50 = 2, MAX_PERNAS_50 = 9;
/** Últimos jogos muito fracos não viram linha (ex.: 4 pontos). */
const MINIMO: Record<EstatNBA, number> = { pts: 12, reb: 5, ast: 4, tres: 2, pr: 18, pa: 18, ra: 8, pra: 22 };

/** Média e acertos da linha nos últimos 5 e 10 jogos, e se a linha é boa. */
export type FormaLinhaNBA = { media5: number; media10: number; bateu5: number; jogos5: number; bateu10: number; jogos10: number;
  avaliacao: "boa" | "apertada" | "arriscada" };
export type PernaOdd50 = PernaMultiplaNBA & { ultimo: number; forma?: FormaLinhaNBA };

/**
 * A linha é boa quando a média dos últimos 5 E dos últimos 10 passa dela e ele bateu em 3+ dos 5; arriscada quando
 * as duas médias ficam abaixo e ele bateu em menos da metade dos 10; apertada no resto.
 */
export function formaLinhaNBA(valores: number[], linha: number): FormaLinhaNBA {
  const u5 = valores.slice(0, 5), u10 = valores.slice(0, 10);
  const media = (v: number[]) => (v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length * 10) / 10 : 0);
  const media5 = media(u5), media10 = media(u10);
  const bateu5 = u5.filter((v) => v >= linha).length, bateu10 = u10.filter((v) => v >= linha).length;
  const avaliacao = media5 >= linha && media10 >= linha && bateu5 >= 3 ? "boa"
    : media5 < linha && media10 < linha && bateu10 * 2 < u10.length ? "arriscada" : "apertada";
  return { media5, media10, bateu5, jogos5: u5.length, bateu10, jogos10: u10.length, avaliacao };
}

/** Pernas candidatas de um jogo: para cada principal jogador, o que ele fez no último jogo em cada estatística. */
export function pernasUltimoJogoNBA(jogo: JogoMultiplaNBA, jogadores: JogadorTemporadaNBA[], contexto: Record<string, ContextoTimeNBA>,
  elegiveis: Map<string, boolean>): PernaOdd50[] {
  const out: PernaOdd50[] = [];
  const minutos = (j: JogadorTemporadaNBA) => j.jogos.slice(0, 5).reduce((s, l) => s + l.min, 0) / Math.max(1, Math.min(5, j.jogos.length));
  const porTime = new Map<string, JogadorTemporadaNBA[]>();
  for (const j of jogadores) {
    if (elegiveis.get(j.id) !== false || !j.jogos.length || minutos(j) < MINUTOS_50) continue; // false = elegível e sem dúvida
    porTime.set(j.timeId, [...(porTime.get(j.timeId) ?? []), j]);
  }
  for (const lista of porTime.values()) {
    for (const j of lista.sort((a, b) => minutos(b) - minutos(a)).slice(0, POR_TIME_50)) {
      const ctx = contexto[j.timeId];
      const { amostra, fatorBase } = amostraJogadorNBA(j, minutos(j), ctx);
      const ultimo = j.jogos[0]!;
      for (const estat of Object.keys(ESTATS_NBA) as EstatNBA[]) {
        const linha = valorEstatNBA(ultimo, estat);
        if (linha < MINIMO[estat]) continue;
        const { prob } = chanceJogadorNBA(amostra, estat, linha, fatorBase * (ctx?.fator[estat] ?? 1));
        if (prob < PROB_MIN_50 || prob > PROB_MAX_50) continue;
        out.push({ eventoId: jogo.id, hora: jogo.hora, jogo: `${jogo.fora} @ ${jogo.casa}`, jogadorId: j.id, jogador: j.nome, time: j.time,
          estat, linha, nome: `${linha}+ ${ESTATS_NBA[estat].nome}`, prob, oddJusta: oddJustaNBA(prob), oddEstimada: oddEstimadaNBA(prob), ultimo: linha,
          forma: formaLinhaNBA(j.jogos.map((l) => valorEstatNBA(l, estat)), linha) });
      }
    }
  }
  return out;
}

/**
 * Junta pernas até a odd estimada ficar entre 40 e 65 com a maior chance de acertar tudo (busca em feixe):
 * um mercado por jogador, no máximo 2 jogadores por jogo, até 9 pernas. Empate: odd mais perto de 50.
 */
export function montarOdd50(cands: PernaOdd50[], data: string, agora = Date.now()): (MultiplaNBA & { pernas: PernaOdd50[] }) | null {
  const ordem = cands.filter((c) => Date.parse(c.hora) > agora).sort((a, b) => b.prob - a.prob).slice(0, 60);
  type Estado = { pernas: PernaOdd50[]; odd: number; chance: number };
  let feixe: Estado[] = [{ pernas: [], odd: 1, chance: 1 }];
  let melhor: Estado | null = null;
  const pontua = (e: Estado) => e.chance - Math.abs(e.odd - ODD_ALVO_50) * 1e-6;
  for (let n = 0; n < MAX_PERNAS_50; n++) {
    const prox: Estado[] = [];
    for (const e of feixe) {
      for (const c of ordem) {
        if (e.pernas.some((p) => p.jogadorId === c.jogadorId) || e.pernas.filter((p) => p.eventoId === c.eventoId).length >= POR_JOGO_50) continue;
        if (e.pernas.length && c.prob > e.pernas[e.pernas.length - 1]!.prob + 1e-9) continue; // evita repetir a mesma combinação em outra ordem
        const novo = { pernas: [...e.pernas, c], odd: e.odd * c.oddEstimada, chance: e.chance * c.prob / 100 };
        if (novo.odd > ODD_MAX_50) continue;
        if (novo.odd >= ODD_MIN_50) { if (!melhor || pontua(novo) > pontua(melhor)) melhor = novo; continue; }
        prox.push(novo);
      }
    }
    // Mantém os 300 caminhos com mais chance para a odd já acumulada.
    feixe = prox.sort((a, b) => b.chance * Math.log(b.odd) - a.chance * Math.log(a.odd)).slice(0, 300);
    if (!feixe.length) break;
  }
  if (!melhor) return null;
  const pernas = [...(melhor as Estado).pernas].sort((a, b) => a.hora.localeCompare(b.hora));
  return { ...resumirMultiplaNBA(pernas, data, new Date(agora).toISOString()), pernas };
}

type PernaConf = { prob: number; oddEstimada: number; ok?: boolean; devolucao?: boolean; forma?: FormaLinhaNBA };
type MultiplaConf = { chance: number; oddEstimada: number; ok?: boolean; devolucao?: boolean; pernas: PernaConf[] };

/**
 * Estatísticas da odd ~50: múltiplas conferidas (anuladas fora), quantas bateram, chance média prometida, lucro em
 * unidades apostando 1 em cada (odd estimada; perna de quem não jogou sai da odd), acerto das pernas e acerto por
 * selo da linha (boa / apertada / arriscada).
 */
export function resumoOdd50(lista: MultiplaConf[]) {
  const conf = lista.filter((m) => m.ok !== undefined && !m.devolucao);
  const bateram = conf.filter((m) => m.ok);
  const oddPaga = (m: MultiplaConf) => m.pernas.filter((p) => !p.devolucao).reduce((s, p) => s * p.oddEstimada, 1);
  const lucro = Math.round(conf.reduce((s, m) => s + (m.ok ? oddPaga(m) - 1 : -1), 0) * 100) / 100;
  const pernas = lista.flatMap((m) => m.pernas).filter((p) => p.ok !== undefined && !p.devolucao);
  const porSelo = (["boa", "apertada", "arriscada"] as const).map((a) => {
    const ps = pernas.filter((p) => p.forma?.avaliacao === a);
    return { avaliacao: a, pernas: ps.length, acertos: ps.filter((p) => p.ok).length, taxa: ps.length ? Math.round(ps.filter((p) => p.ok).length / ps.length * 1000) / 10 : null };
  });
  const media = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length * 10) / 10 : null);
  return {
    multiplas: conf.length, bateram: bateram.length, taxa: conf.length ? Math.round(bateram.length / conf.length * 1000) / 10 : null,
    chanceMedia: media(conf.map((m) => m.chance)), oddMedia: media(conf.map((m) => m.oddEstimada)), lucro,
    roi: conf.length ? Math.round(lucro / conf.length * 1000) / 10 : null,
    pendentes: lista.filter((m) => m.ok === undefined && !m.devolucao).length, anuladas: lista.filter((m) => m.devolucao).length,
    pernas: pernas.length, pernasAcertos: pernas.filter((p) => p.ok).length,
    pernasTaxa: pernas.length ? Math.round(pernas.filter((p) => p.ok).length / pernas.length * 1000) / 10 : null,
    pernasChance: media(pernas.map((p) => p.prob)), porSelo,
  };
}
