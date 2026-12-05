import { chanceMais, chanceMaisTime, type JogoNBA } from "./nba";
import { mesmoTime } from "./odds-99play";

/** Linha principal de total de pontos da 99play para um jogo da NBA. */
export type LinhaTimeNBA99 = { nome: string; linha: number; mais: number; menos: number; variacoes?: LinhaTotalNBA99[] };
export type LinhaTotalNBA99 = { linha: number; mais: number; menos: number };
export type HandicapNBA99 = { nome: string; linha: number; odd: number };
export type TotalNBA99 = { eventoId: number; casa: string; fora: string; linha: number; mais: number; menos: number; times?: LinhaTimeNBA99[]; variacoes?: LinhaTotalNBA99[];
  /** Vencedor (incluindo prorrogação): odd de cada time pelo nome da 99play. */
  vencedor?: Record<string, number>; handicaps?: HandicapNBA99[] };
export type EventoNBA99 = { id: number; competitors?: { name: string }[]; markets?: { name: string; odds?: { label: string; price?: number; status?: number }[] }[] };

export const PROB_MINIMA_TOTAL_NBA = 70;

/** All active paired full-game totals, including integer lines (push possible). */
export function lerVariacoesTotalNBA99(e: EventoNBA99): LinhaTotalNBA99[] {
  const linhas = new Map<number, { mais?: number; menos?: number }>();
  for (const m of e.markets ?? []) {
    if (!m.name.replace(/\s+/g, " ").trim().startsWith("Total (incluindo")) continue;
    for (const o of m.odds ?? []) {
      const r = o.label.match(/^(Mais|Menos) de (\d+)(?:[,.](\d+))?$/);
      if (!r || (o.status ?? 0) !== 0 || !o.price || !Number.isFinite(o.price) || o.price <= 1) continue;
      const linha = Number(`${r[2]}.${r[3] ?? 0}`);
      const v = linhas.get(linha) ?? {};
      v[r[1] === "Mais" ? "mais" : "menos"] = o.price;
      linhas.set(linha, v);
    }
  }
  return [...linhas].flatMap(([linha, v]) => v.mais && v.menos ? [{ linha, mais: v.mais, menos: v.menos }] : []).sort((a, b) => a.linha - b.linha);
}

const parcial = /tempo|quarto|metade|per[ií]odo|\b[1-4][ºo°]/i;
const nomeDe = (e: EventoNBA99, rotulo: string) => (e.competitors ?? []).map((c) => c.name).find((n) => n === rotulo || mesmoTime(n, rotulo));

/**
 * Vencedor e handicap (spread) do jogo inteiro, com tolerância a nomes de mercado: vencedor = mercado cujos dois
 * rótulos são os dois times (sem tempos/quartos); handicap = mercado "Handicap…" com rótulos "Time -5,5" ou
 * "Time (-5,5)". Rótulos que não batem com um time ficam de fora.
 */
export function lerVencedorHandicap99(e: EventoNBA99): { vencedor?: Record<string, number>; handicaps: HandicapNBA99[] } {
  let vencedor: Record<string, number> | undefined;
  const handicaps: HandicapNBA99[] = [];
  const vistos = new Set<string>();
  for (const m of e.markets ?? []) {
    const nome = m.name.replace(/\s+/g, " ").trim();
    if (parcial.test(nome)) continue;
    const ok = (m.odds ?? []).filter((o) => (o.status ?? 0) === 0 && o.price && o.price > 1);
    if (/^handicap/i.test(nome)) {
      for (const o of ok) {
        const r = o.label.trim().match(/^(.+?)\s*\(?([+-]\d+(?:[,.]\d+)?)\)?$/);
        const time = r ? nomeDe(e, r[1]!.trim()) : undefined;
        if (!r || !time) continue;
        const linha = Number(r[2]!.replace(",", "."));
        const k = `${time}|${linha}`;
        if (!vistos.has(k)) { vistos.add(k); handicaps.push({ nome: time, linha, odd: o.price! }); }
      }
    } else if (!vencedor && ok.length === 2 && !/total|pontos|handicap/i.test(nome)) {
      const a = nomeDe(e, ok[0]!.label.trim()), b = nomeDe(e, ok[1]!.label.trim());
      if (a && b && a !== b) vencedor = { [a]: ok[0]!.price!, [b]: ok[1]!.price! };
    }
  }
  return { ...(vencedor ? { vencedor } : {}), handicaps };
}

export function lerTotalNBA99(e: EventoNBA99): TotalNBA99 | null {
  const casa = e.competitors?.[0]?.name, fora = e.competitors?.[1]?.name;
  const mk = e.markets?.find((m) => m.name.replace(/\s+/g, " ").trim().startsWith("Total (incluindo"));
  if (!casa || !fora || !mk) return null;
  const ok = (mk.odds ?? []).filter((o) => (o.status ?? 0) === 0);
  const ler = (t: string) => { for (const o of ok) { const r = o.label.match(new RegExp(`^${t} de (\\d+),(\\d)$`)); if (r && o.price && o.price > 1) return { linha: Number(`${r[1]}.${r[2]}`), odd: o.price }; } return null; };
  const mais = ler("Mais"), menos = ler("Menos");
  if (!mais || !menos || mais.linha !== menos.linha) return null;
  return { eventoId: e.id, casa, fora, linha: mais.linha, mais: mais.odd, menos: menos.odd };
}

export type OportunidadeTotalNBA = { id: string; eventoId: number; jogo: string; resultado: string; linha: number; prob: number; odd: number };

/** Só jogos não iniciados cujo lado mais provável da linha da 99play chega a 70%. */
export function oportunidadesTotalNBA(jogos: JogoNBA[], totais: TotalNBA99[]): OportunidadeTotalNBA[] {
  const out: OportunidadeTotalNBA[] = [];
  for (const j of jogos) {
    if (j.encerrado || j.casa.placar !== undefined || !(j.casa.mediaPontos > 0 && j.fora.mediaPontos > 0)) continue;
    if ([j.casa, j.fora].some((t) => t.historico && t.historico.geral.jogos < 3)) continue;
    const t = totais.find((o) => (mesmoTime(o.casa, j.casa.nome) && mesmoTime(o.fora, j.fora.nome)) || (mesmoTime(o.casa, j.fora.nome) && mesmoTime(o.fora, j.casa.nome)));
    if (!t) continue;
    const pm = Math.round(chanceMais(j, t.linha) * 100);
    const [resultado, prob, odd] = pm >= 50 ? [`Mais de ${t.linha} pontos`, pm, t.mais] as const : [`Menos de ${t.linha} pontos`, 100 - pm, t.menos] as const;
    if (prob >= PROB_MINIMA_TOTAL_NBA) out.push({ id: j.id, eventoId: t.eventoId, jogo: `${j.fora.nome} @ ${j.casa.nome}`, resultado, linha: t.linha, prob, odd });
  }
  return out.sort((a, b) => b.prob - a.prob);
}

/** Linha principal de pontos de cada time: a linha com odds de "mais" e "menos" mais equilibradas. */
export function lerPontosTimes99(e: EventoNBA99): LinhaTimeNBA99[] {
  const out: LinhaTimeNBA99[] = [];
  for (const nome of (e.competitors ?? []).map((c) => c.name)) {
    const mk = e.markets?.find((m) => m.name.replace(/\s+/g, " ").trim().startsWith(`${nome} Pontos Totais (incluindo`));
    if (!mk) continue;
    const linhas = new Map<number, { mais?: number; menos?: number }>();
    for (const o of mk.odds ?? []) {
      const r = o.label.match(/^(Mais|Menos) de (\d+)(?:,(\d))?$/);
      if (!r || (o.status ?? 0) !== 0 || !o.price || o.price <= 1) continue;
      const l = Number(`${r[2]}.${r[3] ?? 0}`), v = linhas.get(l) ?? {};
      v[r[1] === "Mais" ? "mais" : "menos"] = o.price; linhas.set(l, v);
    }
    let melhor: LinhaTimeNBA99 | null = null;
    for (const [linha, v] of linhas) if (v.mais && v.menos && (!melhor || Math.abs(v.mais - v.menos) < Math.abs(melhor.mais - melhor.menos))) melhor = { nome, linha, mais: v.mais, menos: v.menos };
    // Todas as linhas do time com os dois lados (para a múltipla combinada usar linhas mais baixas).
    const variacoes = [...linhas].flatMap(([linha, v]) => v.mais && v.menos ? [{ linha, mais: v.mais, menos: v.menos }] : []).sort((a, b) => a.linha - b.linha);
    if (melhor) out.push({ ...melhor, variacoes });
  }
  return out;
}

export type OportunidadePontosTimeNBA = OportunidadeTotalNBA & { time: string };

/** Pontos de cada time contra a linha principal da 99play; só jogos não iniciados com 70% ou mais. */
export function oportunidadesPontosTimeNBA(jogos: JogoNBA[], totais: TotalNBA99[]): OportunidadePontosTimeNBA[] {
  const out: OportunidadePontosTimeNBA[] = [];
  for (const j of jogos) {
    if (j.encerrado || j.casa.placar !== undefined || !(j.casa.mediaPontos > 0 && j.fora.mediaPontos > 0)) continue;
    if ([j.casa, j.fora].some((t) => t.historico && t.historico.geral.jogos < 3)) continue;
    const t = totais.find((o) => (mesmoTime(o.casa, j.casa.nome) && mesmoTime(o.fora, j.fora.nome)) || (mesmoTime(o.casa, j.fora.nome) && mesmoTime(o.fora, j.casa.nome)));
    for (const lt of t?.times ?? []) {
      const lado = mesmoTime(lt.nome, j.casa.nome) ? "casa" : mesmoTime(lt.nome, j.fora.nome) ? "fora" : null;
      if (!lado || !t) continue;
      const pm = Math.round(chanceMaisTime(j, lado, lt.linha) * 100);
      const [sentido, prob, odd] = pm >= 50 ? ["Mais", pm, lt.mais] as const : ["Menos", 100 - pm, lt.menos] as const;
      if (prob >= PROB_MINIMA_TOTAL_NBA) out.push({ id: `${j.id}:${lado}`, eventoId: t.eventoId, jogo: `${j.fora.nome} @ ${j.casa.nome}`, time: j[lado].nome, resultado: `${j[lado].nome}: ${sentido.toLowerCase()} de ${lt.linha} pontos`, linha: lt.linha, prob, odd });
    }
  }
  return out.sort((a, b) => b.prob - a.prob);
}
