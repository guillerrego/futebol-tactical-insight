/** Palpite de total de pontos da NBA guardado antes do início do jogo. */
export type PalpiteNBA = { id: string; data: string; hora: string; eventoId: number; jogo: string; resultado: string; linha: number; prob: number; odd: number };
export type PalpiteNBAConferido = PalpiteNBA & { total?: number; ok?: boolean };

export function acertouTotalNBA(p: Pick<PalpiteNBA, "resultado" | "linha">, total: number): boolean {
  return p.resultado.startsWith("Mais") ? total > p.linha : total < p.linha;
}

export type ResumoPeriodo = { nome: string; palpites: number; acertos: number; taxa: number | null };
const DIA = 24 * 3600_000;
/** Taxa de acerto por período, contando só palpites já conferidos. `hoje` é a data de Brasília (AAAA-MM-DD). */
export function resumoPorPeriodo(lista: PalpiteNBAConferido[], hoje: string): ResumoPeriodo[] {
  const base = Date.parse(hoje);
  const periodos: [string, number][] = [["Últimos 7 dias", 7], ["Últimos 30 dias", 30], ["Desde o início", Infinity]];
  return periodos.map(([nome, dias]) => {
    const r = lista.filter((p) => p.ok !== undefined && base - Date.parse(p.data) < dias * DIA);
    const acertos = r.filter((p) => p.ok).length;
    return { nome, palpites: r.length, acertos, taxa: r.length ? Math.round((acertos / r.length) * 100) : null };
  });
}
