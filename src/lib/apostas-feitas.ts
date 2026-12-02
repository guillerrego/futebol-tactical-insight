// Seleções que você já apostou (registradas em Minhas apostas), para marcar na tela e evitar aposta repetida.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useContaApostas } from "@/components/ContaApostas";
import { listarApostas } from "@/lib/apostas.functions";
import { idSelecao } from "@/lib/cupom";

/** Chaves "jogo|mercado" de todas as seleções das apostas (simples e pernas das múltiplas). */
export function chavesApostadas(apostas: { fixture_id: number; mercado: string; pernas?: unknown }[]): Set<string> {
  const out = new Set<string>();
  for (const a of apostas) {
    const pernas = Array.isArray(a.pernas) ? (a.pernas as { fixture_id?: unknown; mercado?: unknown }[]) : null;
    if (pernas?.length) for (const p of pernas) { if (typeof p.mercado === "string") out.add(idSelecao({ fixture_id: Number(p.fixture_id), mercado: p.mercado })); }
    else out.add(idSelecao({ fixture_id: Number(a.fixture_id), mercado: a.mercado }));
  }
  return out;
}

/** Usa a mesma consulta da página Minhas apostas (compartilhada); só com login. */
export function useApostasFeitas() {
  const { userId } = useContaApostas();
  const listar = useServerFn(listarApostas);
  const q = useQuery({ queryKey: ["apostas"], queryFn: () => listar(), enabled: !!userId, staleTime: 60_000 });
  const chaves = chavesApostadas(q.data ?? []);
  return (s: { fixture_id: number; mercado: string }) => chaves.has(idSelecao(s));
}
