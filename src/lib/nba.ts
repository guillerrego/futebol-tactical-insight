// Modelo simples da NBA a partir das campanhas e médias de pontos da temporada (sem odds de casas).
export type TimeNBA = { nome: string; logo?: string; campanha: string; campanhaLocal: string; mediaPontos: number; placar?: number };
export type JogoNBA = { id: string; hora: string; status: string; encerrado: boolean; casa: TimeNBA; fora: TimeNBA };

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

/** Chance de vitória do mandante: log5 das campanhas (mandante em casa, visitante fora) + vantagem de casa. */
export function chanceCasa(j: JogoNBA): number {
  const a = aproveitamento(j.casa.campanhaLocal) ?? aproveitamento(j.casa.campanha) ?? 0.5;
  const b = aproveitamento(j.fora.campanhaLocal) ?? aproveitamento(j.fora.campanha) ?? 0.5;
  const p = (a - a * b) / (a + b - 2 * a * b);
  return Math.min(0.97, Math.max(0.03, Number.isFinite(p) ? p : 0.5));
}

export const DESVIO_TOTAL = 18;
export function totalPrevisto(j: JogoNBA) { return j.casa.mediaPontos + j.fora.mediaPontos; }
export function chanceMais(j: JogoNBA, linha: number) { return 1 - normal((linha - totalPrevisto(j)) / DESVIO_TOTAL); }

export type MercadoNBA = { nome: string; prob: number };
export function mercadosNBA(j: JogoNBA): MercadoNBA[] {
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
