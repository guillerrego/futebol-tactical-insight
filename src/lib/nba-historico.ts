export const AMOSTRA_NBA = 15;
export type PartidaRecenteNBA = { id: string; hora: string; adversario: string; casa: boolean; feitos: number; sofridos: number; participantes?: string[] };
export type DesfalqueNBA = { id: string; nome: string; status: string; confirmado: boolean; detalhe: string; data: string };
export type EstatisticaNBA = { jogos: number; vitorias: number; derrotas: number; feitos: number; sofridos: number };
export type HistoricoNBA = {
  partidas: PartidaRecenteNBA[]; geral: EstatisticaNBA; local: EstatisticaNBA;
  semDesfalques: EstatisticaNBA; desfalques: DesfalqueNBA[];
  lesoesDisponiveis: boolean; historicoDisponivel: boolean; cruzamentoDisponivel: boolean;
};
export type EventoESPN = { id: string; date: string; status?: { type?: { completed?: boolean; state?: string; shortDetail?: string } }; competitions?: {
  status?: EventoESPN["status"]; competitors?: { id?: string; homeAway?: string; score?: string | { value?: number }; team?: { id?: string; displayName?: string; logo?: string }; records?: { type: string; summary: string }[] }[];
}[] };

export function ultimos15NBA(eventos: EventoESPN[], timeId: string, inicio: string): PartidaRecenteNBA[] {
  return partidasConcluidasNBA(eventos, timeId, inicio).slice(0, AMOSTRA_NBA);
}

/** Todas as partidas encerradas do time antes de `inicio`, da mais recente para a mais antiga. */
export function partidasConcluidasNBA(eventos: EventoESPN[], timeId: string, inicio: string): PartidaRecenteNBA[] {
  const unicos = new Map<string, PartidaRecenteNBA>();
  for (const e of eventos) {
    const c = e.competitions?.[0];
    if (!(c?.status?.type?.completed ?? e.status?.type?.completed) || Date.parse(e.date) >= Date.parse(inicio)) continue;
    const t = c?.competitors?.find((x) => (x.team?.id ?? x.id) === timeId);
    const rival = c?.competitors?.find((x) => (x.team?.id ?? x.id) !== timeId);
    if (!t || !rival) continue;
    const pontos = (s: typeof t.score) => typeof s === "object" ? s.value : s === undefined ? NaN : Number(s);
    const feitos = pontos(t.score), sofridos = pontos(rival.score);
    if (!Number.isFinite(feitos) || !Number.isFinite(sofridos) || feitos === undefined || sofridos === undefined) continue;
    unicos.set(e.id, { id: e.id, hora: e.date, adversario: rival.team?.displayName ?? "—", casa: t.homeAway === "home", feitos, sofridos });
  }
  return [...unicos.values()].sort((a, b) => b.hora.localeCompare(a.hora));
}

export function resumirNBA(partidas: PartidaRecenteNBA[]): EstatisticaNBA {
  const n = partidas.length;
  const vitorias = partidas.filter((p) => p.feitos > p.sofridos).length;
  return { jogos: n, vitorias, derrotas: n - vitorias, feitos: n ? partidas.reduce((s, p) => s + p.feitos, 0) / n : 0, sofridos: n ? partidas.reduce((s, p) => s + p.sofridos, 0) / n : 0 };
}

export function historicoNBA(partidas: PartidaRecenteNBA[], casa: boolean, desfalques: DesfalqueNBA[], lesoesDisponiveis: boolean, historicoDisponivel = true): HistoricoNBA {
  const confirmados = desfalques.filter((d) => d.confirmado);
  // Only verified boxscores count: a missing boxscore never means a player was absent.
  const sem = confirmados.length ? partidas.filter((p) => p.participantes !== undefined && confirmados.every((d) => !p.participantes?.includes(d.id))) : [];
  return { partidas, geral: resumirNBA(partidas), local: resumirNBA(partidas.filter((p) => p.casa === casa)), semDesfalques: resumirNBA(sem), desfalques, lesoesDisponiveis, historicoDisponivel, cruzamentoDisponivel: confirmados.length > 0 && sem.length >= 3 };
}

export function estatisticaAjustadaNBA(h: HistoricoNBA): EstatisticaNBA {
  if (!h.cruzamentoDisponivel || !h.geral.jogos) return h.geral;
  const peso = h.semDesfalques.jogos / h.geral.jogos;
  const n = h.geral.jogos;
  const taxa = (1 - peso) * h.geral.vitorias / n + peso * h.semDesfalques.vitorias / h.semDesfalques.jogos;
  return { jogos: n, vitorias: taxa * n, derrotas: (1 - taxa) * n, feitos: (1 - peso) * h.geral.feitos + peso * h.semDesfalques.feitos, sofridos: (1 - peso) * h.geral.sofridos + peso * h.semDesfalques.sofridos };
}
/**
 * Datas do placar da ESPN em que um jogo pode aparecer. O placar é organizado pela data dos EUA (leste);
 * jogos que começam depois da meia-noite de Brasília ficam na data anterior. Devolve as duas.
 */
export function datasPlacarNBA(hora: string): string[] {
  const t = Date.parse(hora);
  if (!Number.isFinite(t)) return [];
  return [...new Set([5, 3].map((h) => new Date(t - h * 3600_000).toISOString().slice(0, 10)))];
}
