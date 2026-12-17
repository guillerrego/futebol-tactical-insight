import { temValor } from "./ev-minimo";

/**
 * Futebol "🏆 Melhores mercados do dia" (pedido do usuário): ranking dos tipos de mercado do dia — quantos palpites
 * de cada tipo têm chance de 70%+ e valor (EV de 5%+) pela odd da 99play.
 */
export const TIPOS_MERCADO = ["Gols do jogo", "Gols de cada time", "Ambos marcam", "Escanteios", "Cartões", "Gols no 1º tempo", "Gols no 2º tempo", "Resultado (1x2)", "Dupla chance", "Handicap", "Resultado + gols", "Gols par/ímpar", "Outros"] as const;
export type TipoMercado = (typeof TIPOS_MERCADO)[number];
export const CHANCE_MIN_RANKING = 70;

export function tipoMercado(nome: string): TipoMercado {
  const m = nome.trim();
  if (/^Escanteios: /.test(m)) return "Escanteios";
  if (/^Cart(õ|o)es: /.test(m)) return "Cartões";
  if (/^1º tempo: /.test(m)) return "Gols no 1º tempo";
  if (/^2º tempo: /.test(m)) return "Gols no 2º tempo";
  if (/^(Vitória .+|Empate) e (ambos marcam|(Mais|Menos) de [\d.,]+ gols)$/.test(m) || / vence sem sofrer gol$/.test(m)) return "Resultado + gols";
  if (/^Gols: (par|ímpar)$/.test(m)) return "Gols par/ímpar";
  if (/^Ambos marcam/i.test(m)) return "Ambos marcam";
  if (/^(Mais|Menos) de [\d.,]+ gols$/.test(m)) return "Gols do jogo";
  if (/^Handicap /.test(m)) return "Handicap";
  if (/ ou empate$|\(sem empate\)$/.test(m)) return "Dupla chance";
  if (/^Vitória |^Empate$/.test(m)) return "Resultado (1x2)";
  if (/ marca( 2\+)?$| não marca$|: (Mais|Menos) de [\d.,]+ gols$/.test(m)) return "Gols de cada time";
  return "Outros";
}

type Cand = { fixture: number; mercado: string; chance: number; odd: number; ev: number };
export type LinhaRanking<T extends Cand> = { tipo: TipoMercado; comOdd: number; bons: T[]; chanceMedia: number; evMedio: number };

/** Ordena os tipos pelo número de palpites bons (chance ≥70% e EV ≥5%), depois pelo EV médio deles; bons do maior EV ponderado pela chance. */
export function rankingMercados<T extends Cand>(cands: T[]): LinhaRanking<T>[] {
  const por = new Map<TipoMercado, T[]>();
  const vistos = new Set<string>();
  for (const c of cands) {
    const k = `${c.fixture}|${c.mercado}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    const t = tipoMercado(c.mercado);
    por.set(t, [...(por.get(t) ?? []), c]);
  }
  const media = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : 0);
  return [...por.entries()].map(([tipo, lista]) => {
    const bons = lista.filter((x) => x.chance >= CHANCE_MIN_RANKING && temValor(x.ev)).sort((a, b) => b.chance - a.chance || b.ev - a.ev);
    return { tipo, comOdd: lista.length, bons, chanceMedia: media(bons.map((x) => x.chance)), evMedio: media(bons.map((x) => x.ev)) };
  }).sort((a, b) => b.bons.length - a.bons.length || b.evMedio - a.evMedio || b.comOdd - a.comOdd);
}
