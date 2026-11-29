import { chanceMais, type JogoNBA } from "./nba";
import { mesmoTime } from "./odds-99play";

/** Linha principal de total de pontos da 99play para um jogo da NBA. */
export type TotalNBA99 = { eventoId: number; casa: string; fora: string; linha: number; mais: number; menos: number };
type EventoNBA99 = { id: number; competitors?: { name: string }[]; markets?: { name: string; odds?: { label: string; price?: number; status?: number }[] }[] };

export const PROB_MINIMA_TOTAL_NBA = 70;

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
