import { useQuery } from "@tanstack/react-query";
import { GraficoPalitos } from "@/components/GraficoPalitos";
import { graficosJogadoresNBA } from "@/lib/nba.functions";
import type { JogoNBA } from "@/lib/nba";
import type { EstatNBA } from "@/lib/nba-jogadores";

type Item = { eventoId: string; jogadorId: string; estat: EstatNBA };
const chave = (i: Item) => `${i.eventoId}:${i.jogadorId}:${i.estat}`;

/**
 * Busca de uma vez o gráfico dos últimos 10 jogos dos jogadores de uma lista (17/12/2026, pedido do usuário).
 * Precisa dos jogos do dia para achar os times de cada perna; perna de jogo que não está na lista fica sem gráfico.
 */
export function useGraficosJogadoresNBA(itens: Item[], jogos: JogoNBA[]) {
  const porId = new Map(jogos.map((j) => [j.id, j]));
  const pedidos = [...new Map(itens.map((i) => [chave(i), i])).values()].flatMap((i) => {
    const j = porId.get(i.eventoId);
    return j?.casa.id && j.fora.id ? [{ ...i, hora: j.hora, casaId: j.casa.id, casa: j.casa.nome, foraId: j.fora.id, fora: j.fora.nome }] : [];
  }).slice(0, 120);
  const q = useQuery({
    queryKey: ["nba", "graficos-jogadores", pedidos.map(chave).sort().join(",")],
    queryFn: () => graficosJogadoresNBA({ data: { itens: pedidos } }),
    enabled: pedidos.length > 0,
    staleTime: 15 * 60_000,
    retry: 1,
  });
  return (i: Item) => q.data?.[chave(i)];
}

/** Palitos de um jogador com a linha do palpite (valor ≥ linha = bateu). */
export function PalitosJogadorNBA({ grafico, linha, nome }: { grafico: { valor: number; hora: string }[] | undefined; linha: number; nome: string }) {
  if (!grafico?.length) return null;
  return <GraficoPalitos jogos={grafico} linha={linha} rotulo={`bateu ${nome} nos últimos ${grafico.length}`} />;
}
