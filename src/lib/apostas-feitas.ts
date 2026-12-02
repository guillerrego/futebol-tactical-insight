// Seleções que você já apostou (registradas em Minhas apostas), para marcar na tela e evitar aposta repetida.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useContaApostas } from "@/components/ContaApostas";
import { listarApostas } from "@/lib/apostas.functions";

const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Chave da seleção que não muda quando a linha muda ao longo do dia:
 * jogador + estatística ("15+ pontos" e "18+ pontos" do mesmo jogador contam como a mesma aposta),
 * pontos do time, total do jogo e vencedor. Outros mercados usam o texto exato.
 */
export function chaveSelecao(fixtureId: number, mercado: string): string {
  const m = mercado.trim();
  const jog = m.match(/^(.+?)\s*[·:]\s*\d+\+\s*(pontos|rebotes|assist[eê]ncias|cestas de 3)$/i);
  if (jog) return `${fixtureId}|jogador:${norm(jog[1]!)}:${norm(jog[2]!)}`;
  const pts = m.match(/^(?:(.+?)\s*:\s*)?(?:mais|menos) de \d+(?:[.,]\d+)? pontos$/i);
  if (pts) return !pts[1] || norm(pts[1]) === "total do jogo" ? `${fixtureId}|total` : `${fixtureId}|time:${norm(pts[1])}`;
  const vit = m.match(/^vit[oó]ria (.+)$/i);
  if (vit) return `${fixtureId}|vitoria:${norm(vit[1]!)}`;
  return `${fixtureId}|${m}`;
}

/** Seleções já apostadas (simples e pernas de múltiplas): chave → texto do mercado apostado. */
export function chavesApostadas(apostas: { fixture_id: number; mercado: string; pernas?: unknown }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of apostas) {
    const pernas = Array.isArray(a.pernas) ? (a.pernas as { fixture_id?: unknown; mercado?: unknown }[]) : null;
    if (pernas?.length) for (const p of pernas) { if (typeof p.mercado === "string") out.set(chaveSelecao(Number(p.fixture_id), p.mercado), p.mercado); }
    else out.set(chaveSelecao(Number(a.fixture_id), a.mercado), a.mercado);
  }
  return out;
}

/** Usa a mesma consulta da página Minhas apostas (compartilhada); só com login. */
export function useApostasFeitas() {
  const { userId } = useContaApostas();
  const listar = useServerFn(listarApostas);
  const q = useQuery({ queryKey: ["apostas"], queryFn: () => listar(), enabled: !!userId, staleTime: 60_000 });
  const chaves = chavesApostadas(q.data ?? []);
  /** Devolve o mercado que você apostou nessa seleção (pode ser outra linha), ou undefined. */
  return (s: { fixture_id: number; mercado: string }) => chaves.get(chaveSelecao(s.fixture_id, s.mercado));
}
