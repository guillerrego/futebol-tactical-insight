import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { oddsVelvet, type ItemVelvet } from "@/lib/odds-velvet.functions";
import { temValor } from "@/lib/ev-minimo";

/** Chave de um palpite para achar a odd da Velvet. */
export const chaveVelvet = (i: { esporte: string; jogo: string; mercado: string }) => `${i.esporte}|${i.jogo}|${i.mercado}`;

/**
 * Busca de uma vez as odds da Velvet Spin dos palpites de uma lista (16/12/2026, pedido do usuário).
 * Só jogos que ainda não começaram. Devolve uma função que dá a odd pelo palpite.
 */
export function useOddsVelvet(itens: { esporte: string; jogo: string; hora?: string; mercado: string }[]) {
  const ler = useServerFn(oddsVelvet);
  const validos: ItemVelvet[] = itens.flatMap((i) => (i.esporte === "futebol" || i.esporte === "nba") && (!i.hora || Date.parse(i.hora) > Date.now())
    ? [{ esporte: i.esporte, jogo: i.jogo, mercado: i.mercado, ...(i.hora ? { hora: i.hora } : {}) }] : []);
  const unicos = [...new Map(validos.map((i) => [chaveVelvet(i), i])).values()].slice(0, 80);
  const q = useQuery({
    queryKey: ["velvet", unicos.map(chaveVelvet).sort().join("~")],
    queryFn: () => ler({ data: { itens: unicos } }),
    enabled: unicos.length > 0,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    retry: 1,
  });
  const mapa = new Map<string, number>();
  q.data?.odds.forEach((o, n) => { if (o) mapa.set(chaveVelvet(unicos[n]!), o); });
  return (i: { esporte: string; jogo: string; mercado: string }) => mapa.get(chaveVelvet(i));
}

const fmt = (n: number) => n.toFixed(2).replace(".", ",");

/** Selo "Velvet 1,92": verde quando paga mais que a 99play, cinza quando paga menos ou igual. */
export function SeloVelvet({ odd99, velvet }: { odd99: number; velvet: number | undefined }) {
  if (!velvet) return null;
  const melhor = velvet > odd99 + 0.004;
  return <span title={melhor ? "A Velvet Spin paga mais neste palpite" : "A 99play paga igual ou mais"}
    className={`rounded px-1.5 py-0.5 text-[11px] ${melhor ? "bg-emerald-500/20 font-semibold text-emerald-300" : "bg-muted text-muted-foreground"}`}>
    Velvet {fmt(velvet)}{melhor ? " ⬆" : ""}
  </span>;
}

/** Odd real da Velvet num mercado de jogador da NBA, com o valor (EV) pela chance do app já corrigida. */
export function SeloVelvetJogador({ velvet, chance }: { velvet: number | undefined; chance: number }) {
  if (!velvet) return null;
  const ev = Math.round((chance / 100 * velvet - 1) * 100);
  const bom = temValor(ev);
  return <span title="Odd real da Velvet Spin para este mercado de jogador; EV = chance do app × odd − 1"
    className={`rounded px-1.5 py-0.5 text-[11px] ${bom ? "bg-emerald-500/20 font-semibold text-emerald-300" : "bg-muted text-muted-foreground"}`}>
    Velvet {fmt(velvet)} · {bom ? `EV +${ev}%` : "sem valor"}
  </span>;
}
