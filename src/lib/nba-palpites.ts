/** Palpite de total de pontos da NBA guardado antes do início do jogo. */
export type PalpiteNBA = { id: string; data: string; hora: string; eventoId: number; jogo: string; resultado: string; linha: number; prob: number; odd: number; tipo?: "principal" | "variacao" };
export type PalpiteNBAConferido = PalpiteNBA & { total?: number; ok?: boolean; devolucao?: boolean };

/** Uma chave por jogo e tipo: só um palpite de variação por jogo fica no histórico (o primeiro guardado antes do início). */
export function chavePalpiteNBA(p: PalpiteNBA): string {
  return p.tipo === "variacao" ? `nba-palpite:${p.id}:variacao` : `nba-palpite:${p.id}`;
}

/**
 * Mostra só uma variação por jogo no histórico: a de maior probabilidade.
 * Registros antigos tinham várias linhas por jogo; eles continuam guardados, só não aparecem.
 */
export function umaVariacaoPorJogo<T extends PalpiteNBA>(lista: T[]): T[] {
  const melhor = new Map<string, T>();
  for (const p of lista) {
    if (p.tipo !== "variacao") continue;
    const atual = melhor.get(p.id);
    if (!atual || p.prob > atual.prob) melhor.set(p.id, p);
  }
  return lista.filter((p) => p.tipo !== "variacao" || melhor.get(p.id) === p);
}

export function conferirPalpiteNBA(p: PalpiteNBA, total: number): PalpiteNBAConferido {
  return total === p.linha ? { ...p, total, devolucao: true } : { ...p, total, ok: acertouTotalNBA(p, total) };
}

export function acertouTotalNBA(p: Pick<PalpiteNBA, "resultado" | "linha">, total: number): boolean {
  return p.resultado.startsWith("Mais") ? total > p.linha : total < p.linha;
}

export type ResumoPeriodo = { nome: string; palpites: number; acertos: number; taxa: number | null; devolucoes: number; pendentes: number; jogos: number };
const DIA = 24 * 3600_000;
/** Taxa de acerto por período, contando só palpites já conferidos. `hoje` é a data de Brasília (AAAA-MM-DD). */
export function resumoPorPeriodo(lista: { id: string; data: string; ok?: boolean; devolucao?: boolean }[], hoje: string): ResumoPeriodo[] {
  const base = Date.parse(hoje);
  const periodos: [string, number][] = [["Últimos 7 dias", 7], ["Últimos 30 dias", 30], ["Desde o início", Infinity]];
  return periodos.map(([nome, dias]) => {
    const periodo = lista.filter((p) => base - Date.parse(p.data) < dias * DIA);
    const r = periodo.filter((p) => p.ok !== undefined && !p.devolucao);
    const acertos = r.filter((p) => p.ok).length;
    return { nome, palpites: r.length, acertos, taxa: r.length ? Math.round((acertos / r.length) * 100) : null,
      devolucoes: periodo.filter((p) => p.devolucao).length, pendentes: periodo.filter((p) => p.ok === undefined && !p.devolucao).length,
      jogos: new Set(r.map((p) => p.id)).size };
  });
}
