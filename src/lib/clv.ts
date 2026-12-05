// CLV (closing line value): a odd que você pegou × a odd da 99play perto do início do jogo. Regras puras.
import { mesmoTime, type Odd99 } from "./odds-99play";
import type { TotalNBA99 } from "./odds-99play-nba";

export type FechamentoFutebol = { casa: string; fora: string; hora: string; odds: Odd99; lidoEm: string };
export type FechamentoNBA = { total: TotalNBA99; hora: string; lidoEm: string };

/** Odd da 99play do mercado de futebol com o nome que o app usa (mesmos nomes do EV+). */
export function oddFechamentoFutebol(mercado: string, f: Pick<FechamentoFutebol, "casa" | "fora" | "odds">): number | null {
  if (mercado === "Empate") return f.odds.empate > 1 ? f.odds.empate : null;
  for (const [k, v] of Object.entries(f.odds.mercados ?? {})) if (k.replaceAll("{C}", f.casa).replaceAll("{F}", f.fora) === mercado) return v;
  return null;
}

const lado = (l: { mais: number; menos: number }, s: string) => (s.toLowerCase() === "mais" ? l.mais : l.menos);
const naLinha = (linhas: { linha: number; mais: number; menos: number }[], linha: number, s: string) => {
  const l = linhas.find((x) => Math.abs(x.linha - linha) < 1e-9);
  return l ? lado(l, s) : null;
};

/** Odd da 99play de um total ("[Total do jogo: ]Mais de L pontos") ou de pontos de time ("Time: mais de L pontos"). */
export function oddFechamentoNBA(mercado: string, t: TotalNBA99): number | null {
  const v = mercado.trim().match(/^vit[oó]ria (.+)$/i);
  if (v) { for (const [nome, odd] of Object.entries(t.vencedor ?? {})) if (mesmoTime(nome, v[1]!)) return odd; return null; }
  const h = mercado.trim().match(/^handicap (.+) ([+-]\d+(?:[.,]\d+)?)$/i);
  if (h) return t.handicaps?.find((x) => mesmoTime(x.nome, h[1]!) && Math.abs(x.linha - Number(h[2]!.replace(",", "."))) < 1e-9)?.odd ?? null;
  const m = mercado.trim().match(/^(?:(.+?)\s*:\s*)?(mais|menos) de (\d+(?:[.,]\d+)?) pontos$/i);
  if (!m) return null;
  const linha = Number(m[3]!.replace(",", "."));
  const prefixo = m[1]?.trim();
  if (!prefixo || /^total do jogo$/i.test(prefixo)) return naLinha([t, ...(t.variacoes ?? [])], linha, m[2]!);
  const time = t.times?.find((x) => mesmoTime(x.nome, prefixo));
  return time ? naLinha([time, ...(time.variacoes ?? [])], linha, m[2]!) : null;
}

/** CLV em %: quanto a odd pega ficou acima (+) ou abaixo (−) da odd de fechamento. */
export const clvPct = (tomada: number, fechamento: number) => Math.round((tomada / fechamento - 1) * 1000) / 10;

/** Resumo: CLV médio e em quantas apostas você pegou odd melhor que a de fechamento. */
export function resumoCLV(lista: number[]) {
  if (!lista.length) return null;
  const media = Math.round(lista.reduce((s, x) => s + x, 0) / lista.length * 10) / 10;
  const bateu = lista.filter((x) => x > 0).length;
  return { apostas: lista.length, media, bateu, pctBateu: Math.round(bateu / lista.length * 1000) / 10 };
}
