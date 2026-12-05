import { estatisticaAjustadaNBA, type HistoricoNBA } from "./nba-historico";
// Recent form and empirical absence samples, without bookmaker odds.
export type TimeNBA = { id?: string; nome: string; logo?: string; campanha: string; campanhaLocal: string; mediaPontos: number; placar?: number; historico?: HistoricoNBA };
/** Confronto direto anterior, já na orientação do jogo atual (pontos do mandante e do visitante de hoje). */
export type ConfrontoNBA = { hora: string; casaPts: number; foraPts: number; mandoDoCasa: boolean };
export type JogoNBA = { id: string; hora: string; status: string; encerrado: boolean; casa: TimeNBA; fora: TimeNBA; confrontos?: ConfrontoNBA[] };

export function aproveitamento(c: string): number | null {
  const [v = NaN, d = NaN] = c.split("-").map(Number);
  if (!Number.isFinite(v) || !Number.isFinite(d) || v + d === 0) return null;
  return (v + 1) / (v + d + 2); // suavizado no início da temporada
}

function normal(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const p = 0.3989423 * Math.exp((-x * x) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

function taxaTime(t: TimeNBA): number {
  if (!t.historico) return aproveitamento(t.campanhaLocal) ?? aproveitamento(t.campanha) ?? 0.5;
  const h = t.historico, a = estatisticaAjustadaNBA(h);
  const geral = (a.vitorias + 1) / (a.jogos + 2);
  const local = (h.local.vitorias + 1) / (h.local.jogos + 2);
  const pesoLocal = 0.3 * h.local.jogos / Math.max(1, h.geral.jogos);
  return geral * (1 - pesoLocal) + local * pesoLocal;
}
/** Log5 using the last fifteen completed pre-tipoff games and a shrunk venue sample. */
export function chanceCasa(j: JogoNBA): number {
  const a = taxaTime(j.casa);
  const b = taxaTime(j.fora);
  const p = (a - a * b) / (a + b - 2 * a * b);
  return Math.min(0.97, Math.max(0.03, Number.isFinite(p) ? p : 0.5));
}

export const DESVIO_TOTAL = 18;
export function totalPrevisto(j: JogoNBA) {
  if (!j.casa.historico || !j.fora.historico) return j.casa.mediaPontos + j.fora.mediaPontos;
  const a = estatisticaAjustadaNBA(j.casa.historico), b = estatisticaAjustadaNBA(j.fora.historico);
  return (a.feitos + b.sofridos + b.feitos + a.sofridos) / 2;
}
export const DESVIO_TIME = 12;
/** Pontos esperados de um time: média do que ele marca com o que o adversário sofre. */
export function pontosPrevistos(j: JogoNBA, lado: "casa" | "fora") {
  const t = j[lado], o = j[lado === "casa" ? "fora" : "casa"];
  if (!t.historico || !o.historico) return t.mediaPontos;
  return (estatisticaAjustadaNBA(t.historico).feitos + estatisticaAjustadaNBA(o.historico).sofridos) / 2;
}
export function chanceMaisTime(j: JogoNBA, lado: "casa" | "fora", linha: number) { return 1 - normal((linha - pontosPrevistos(j, lado)) / DESVIO_TIME); }
export function chanceMais(j: JogoNBA, linha: number) { return 1 - normal((linha - totalPrevisto(j)) / DESVIO_TOTAL); }
/** Desvio da diferença final de pontos de um jogo da NBA. */
export const DESVIO_MARGEM = 13;
/** Chance de o time cobrir o handicap (ex.: −5,5 = vencer por 6+; +5,5 = não perder por 6+), pela diferença prevista. */
export function chanceHandicap(j: JogoNBA, lado: "casa" | "fora", linha: number) {
  const outro = lado === "casa" ? "fora" : "casa";
  const margem = pontosPrevistos(j, lado) - pontosPrevistos(j, outro);
  return 1 - normal((-linha - margem) / DESVIO_MARGEM);
}

export type MercadoNBA = { nome: string; prob: number };
export function mercadosNBA(j: JogoNBA): MercadoNBA[] {
  if ([j.casa, j.fora].some((t) => t.historico && t.historico.geral.jogos < 3)) return [];
  const pc = chanceCasa(j);
  const out: MercadoNBA[] = [
    { nome: `Vitória ${j.casa.nome}`, prob: Math.round(pc * 100) },
    { nome: `Vitória ${j.fora.nome}`, prob: Math.round((1 - pc) * 100) },
  ];
  if (j.casa.mediaPontos > 0 && j.fora.mediaPontos > 0) {
    const base = Math.round(totalPrevisto(j) / 5) * 5;
    for (const l of [base - 20.5, base - 10.5]) out.push({ nome: `Mais de ${l} pontos`, prob: Math.round(chanceMais(j, l) * 100) });
    for (const l of [base + 10.5, base + 20.5]) out.push({ nome: `Menos de ${l} pontos`, prob: Math.round((1 - chanceMais(j, l)) * 100) });
  }
  return out;
}
