import { useQuery } from "@tanstack/react-query";
import { tabelasCalibracao } from "./calibracao.functions";
import { categoriaDaSelecao, chanceCorrigida, type CategoriaCalibracao } from "./calibracao";

/** Correção das chances pelo histórico (uma leitura a cada 30 minutos); sem dados, a chance fica igual. */
export function useCalibracao() {
  const q = useQuery({ queryKey: ["calibracao"], queryFn: () => tabelasCalibracao(), staleTime: 30 * 60_000, refetchOnWindowFocus: false });
  const corrigir = (categoria: CategoriaCalibracao, prob: number) => chanceCorrigida(prob, q.data?.[categoria]);
  const daSelecao = (fixtureId: number, mercado: string, prob: number) => corrigir(categoriaDaSelecao(fixtureId, mercado), prob);
  return { corrigir, daSelecao, pronta: Boolean(q.data) };
}
