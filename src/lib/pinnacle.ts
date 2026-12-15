// "Valor pela Pinnacle" (pedido do usuário): compara a odd da 99play com a odd justa da Pinnacle (a casa mais afiada,
// sem a margem dela). Se a 99play paga 5%+ acima do justo, a aposta tem valor sem depender do modelo do app.
// Regras puras, sem rede.
import { temValor } from "./ev-minimo";
import { mesmoTime, type Odd99 } from "./odds-99play";
import type { TotalNBA99 } from "./odds-99play-nba";

export type SaidaOddsApi = { name: string; price: number; point?: number };
export type EventoOddsApi = { id: string; sport_key: string; commence_time: string; home_team: string; away_team: string;
  bookmakers?: { key: string; markets?: { key: string; outcomes?: SaidaOddsApi[] }[] }[] };
export type ValorPinnacle = { esporte: "futebol" | "nba"; fixture: number; jogo: string; hora: string; mercado: string;
  odd: number; oddJusta: number; chance: number; ev: number; evento99?: number };

/** Tira a margem: probabilidade justa de cada lado (soma 1). */
export function semMargem(odds: number[]): number[] {
  const inv = odds.map((o) => (o > 1 ? 1 / o : 0));
  const soma = inv.reduce((s, x) => s + x, 0);
  return soma > 0 ? inv.map((x) => x / soma) : odds.map(() => 0);
}

const mercadoPin = (e: EventoOddsApi, chave: string) => e.bookmakers?.find((b) => b.key === "pinnacle")?.markets?.find((m) => m.key === chave)?.outcomes ?? [];
const duas = (n: number) => Math.round(n * 100) / 100;

function valor(base: Omit<ValorPinnacle, "odd" | "oddJusta" | "chance" | "ev" | "mercado">, mercado: string, odd: number | undefined, p: number): ValorPinnacle | null {
  if (!odd || !(odd > 1) || !(p > 0)) return null;
  const ev = Math.round((p * odd - 1) * 1000) / 10;
  return { ...base, mercado, odd, oddJusta: duas(1 / p), chance: Math.round(p * 1000) / 10, ev };
}

/** O evento da Odds API do mesmo jogo (nomes parecidos e começo até 3 horas de diferença). */
export function acharEvento(eventos: EventoOddsApi[], casa: string, fora: string, hora: string): { e: EventoOddsApi; invertido: boolean } | null {
  const t = Date.parse(hora);
  for (const e of eventos) {
    if (Math.abs(Date.parse(e.commence_time) - t) > 3 * 3600_000) continue;
    if (mesmoTime(e.home_team, casa) && mesmoTime(e.away_team, fora)) return { e, invertido: false };
    if (mesmoTime(e.home_team, fora) && mesmoTime(e.away_team, casa)) return { e, invertido: true };
  }
  return null;
}

/** Futebol: 1x2, dupla chance e total de gols (mesma linha) da 99play contra a Pinnacle sem margem. */
export function valoresFutebol(jogo: { id: number; casa: string; fora: string; hora: string }, e: EventoOddsApi, invertido: boolean, o99: Odd99): ValorPinnacle[] {
  const base = { esporte: "futebol" as const, fixture: jogo.id, jogo: `${jogo.casa} × ${jogo.fora}`, hora: jogo.hora, evento99: o99.eventoId };
  const out: (ValorPinnacle | null)[] = [];
  const h2h = mercadoPin(e, "h2h");
  const casaApi = invertido ? e.away_team : e.home_team, foraApi = invertido ? e.home_team : e.away_team;
  const oc = h2h.find((x) => x.name === casaApi)?.price, of = h2h.find((x) => x.name === foraApi)?.price, oe = h2h.find((x) => /^draw$/i.test(x.name))?.price;
  if (oc && of && oe) {
    const [pc, pe, pf] = semMargem([oc, oe, of]) as [number, number, number];
    const m = o99.mercados ?? {};
    out.push(valor(base, `Vitória ${jogo.casa}`, o99.um || m["Vitória {C}"], pc), valor(base, "Empate", o99.empate, pe), valor(base, `Vitória ${jogo.fora}`, o99.dois || m["Vitória {F}"], pf),
      valor(base, `${jogo.casa} ou empate`, m["{C} ou empate"], pc + pe), valor(base, `${jogo.fora} ou empate`, m["{F} ou empate"], pf + pe),
      valor(base, `${jogo.casa} ou ${jogo.fora} (sem empate)`, m["{C} ou {F} (sem empate)"], pc + pf));
  }
  const tot = mercadoPin(e, "totals");
  for (const over of tot.filter((x) => /^over$/i.test(x.name) && x.point !== undefined && !Number.isInteger(x.point))) {
    const under = tot.find((x) => /^under$/i.test(x.name) && x.point === over.point);
    if (!under) continue;
    const [pm, pn] = semMargem([over.price, under.price]) as [number, number];
    out.push(valor(base, `Mais de ${over.point} gols`, o99.mercados?.[`Mais de ${over.point} gols`], pm), valor(base, `Menos de ${over.point} gols`, o99.mercados?.[`Menos de ${over.point} gols`], pn));
  }
  return out.filter((x): x is ValorPinnacle => x !== null);
}

/** NBA: vencedor e total de pontos (mesma linha, principal ou alternativa) da 99play contra a Pinnacle sem margem. */
export function valoresNBA(jogo: { id: string; casa: string; fora: string; hora: string }, e: EventoOddsApi, t: TotalNBA99): ValorPinnacle[] {
  const base = { esporte: "nba" as const, fixture: Number(jogo.id), jogo: `${jogo.fora} @ ${jogo.casa}`, hora: jogo.hora, evento99: t.eventoId };
  const out: (ValorPinnacle | null)[] = [];
  const h2h = mercadoPin(e, "h2h");
  if (h2h.length === 2) {
    const [p1, p2] = semMargem(h2h.map((x) => x.price)) as [number, number];
    for (const [saida, p] of [[h2h[0]!, p1], [h2h[1]!, p2]] as const) {
      const nome = mesmoTime(saida.name, jogo.casa) ? jogo.casa : mesmoTime(saida.name, jogo.fora) ? jogo.fora : null;
      const odd = nome ? Object.entries(t.vencedor ?? {}).find(([n]) => mesmoTime(n, nome))?.[1] : undefined;
      if (nome) out.push(valor(base, `Vitória ${nome}`, odd, p));
    }
  }
  const linhas = [{ linha: t.linha, mais: t.mais, menos: t.menos }, ...(t.variacoes ?? [])];
  for (const over of mercadoPin(e, "totals").filter((x) => /^over$/i.test(x.name) && x.point !== undefined && !Number.isInteger(x.point))) {
    const under = mercadoPin(e, "totals").find((x) => /^under$/i.test(x.name) && x.point === over.point);
    const l = linhas.find((x) => Math.abs(x.linha - over.point!) < 1e-9);
    if (!under || !l) continue;
    const [pm, pn] = semMargem([over.price, under.price]) as [number, number];
    out.push(valor(base, `Mais de ${l.linha} pontos`, l.mais, pm), valor(base, `Menos de ${l.linha} pontos`, l.menos, pn));
  }
  return out.filter((x): x is ValorPinnacle => x !== null);
}

/** Só o que tem valor (EV de 5% ou mais), maior EV primeiro. */
export const comValorPinnacle = (xs: ValorPinnacle[]) => xs.filter((x) => temValor(x.ev)).sort((a, b) => b.ev - a.ev);

/** Ligas do app (id da API-Football) → chave do esporte na The Odds API. */
export const LIGAS_ODDS_API: Record<number, string> = {
  39: "soccer_epl", 40: "soccer_efl_champ", 45: "soccer_fa_cup", 48: "soccer_england_efl_cup", 140: "soccer_spain_la_liga", 135: "soccer_italy_serie_a", 78: "soccer_germany_bundesliga",
  61: "soccer_france_ligue_one", 94: "soccer_portugal_primeira_liga", 88: "soccer_netherlands_eredivisie", 71: "soccer_brazil_campeonato",
  2: "soccer_uefa_champs_league", 3: "soccer_uefa_europa_league", 848: "soccer_uefa_europa_conference_league", 13: "soccer_conmebol_copa_libertadores",
  11: "soccer_conmebol_copa_sudamericana", 128: "soccer_argentina_primera_division", 137: "soccer_italy_coppa_italia", 143: "soccer_spain_copa_del_rey",
  81: "soccer_germany_dfb_pokal", 265: "soccer_chile_campeonato",
};
