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
export function useOddsVelvet(itens: { esporte: string; jogo: string; hora?: string; mercado: string; fixture?: number | string | null }[]) {
  const ler = useServerFn(oddsVelvet);
  const validos: ItemVelvet[] = itens.flatMap((i) => (i.esporte === "futebol" || i.esporte === "nba") && (!i.hora || Date.parse(i.hora) > Date.now())
    ? [{ esporte: i.esporte, jogo: i.jogo, mercado: i.mercado, ...(i.hora ? { hora: i.hora } : {}), ...(Number(i.fixture) > 0 ? { fixture: Number(i.fixture) } : {}) }] : []);
  const unicos = [...new Map(validos.map((i) => [chaveVelvet(i), i])).values()].slice(0, 80);
  const q = useQuery({
    queryKey: ["velvet", unicos.map(chaveVelvet).sort().join("~")],
    queryFn: () => ler({ data: { itens: unicos } }),
    enabled: unicos.length > 0,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    retry: 1,
  });
  // Melhor casa alternativa à 99play: Velvet Spin ou 1win (27/12/2026), a que pagar mais.
  const mapa = new Map<string, OddAlternativa>();
  unicos.forEach((it, n) => {
    const v = q.data?.odds[n] ?? null, w = q.data?.odds1w?.[n] ?? null;
    if (!v && !w) return;
    const url1w = it.fixture ? q.data?.links1w?.[String(it.fixture)] : undefined;
    mapa.set(chaveVelvet(it), w && (!v || w > v) ? { odd: w, casa: "1win", ...(v ? { velvet: v } : {}), w1: w, ...(url1w ? { url: url1w } : {}) } : { odd: v!, casa: "Velvet", velvet: v!, ...(w ? { w1: w } : {}), ...(url1w ? { url: url1w } : {}) });
  });
  return (i: { esporte: string; jogo: string; mercado: string }) => mapa.get(chaveVelvet(i));
}

/** Odd da casa alternativa que paga mais (Velvet Spin ou 1win). */
export type OddAlternativa = { odd: number; casa: "Velvet" | "1win"; velvet?: number; w1?: number; url?: string };
const num = (v: number | OddAlternativa | undefined): OddAlternativa | undefined => (typeof v === "number" ? { odd: v, casa: "Velvet", velvet: v } : v);

const fmt = (n: number) => n.toFixed(2).replace(".", ",");

/** Selo "Velvet 1,92": verde quando paga mais que a 99play, cinza quando paga menos ou igual. */
export function SeloVelvet({ odd99, velvet }: { odd99: number; velvet: number | OddAlternativa | undefined }) {
  const v = num(velvet);
  if (!v) return null;
  // As três casas lado a lado (28/12/2026, pedido do usuário): a 99play já aparece no texto; aqui Velvet e 1win,
  // com a que paga mais que a 99play (e mais que a outra) em verde.
  const casas: { nome: "Velvet" | "1win"; odd: number; url?: string }[] = [
    ...(v.velvet ? [{ nome: "Velvet" as const, odd: v.velvet }] : []),
    ...(v.w1 ? [{ nome: "1win" as const, odd: v.w1, ...(v.url ? { url: v.url } : {}) }] : []),
  ];
  const topo = Math.max(odd99, ...casas.map((c) => c.odd));
  return <span className="inline-flex flex-wrap items-center gap-1">{casas.map((c) => {
    const melhor = c.odd > odd99 + 0.004 && c.odd >= topo - 0.004;
    const cls = `rounded px-1.5 py-0.5 text-[11px] ${melhor ? "bg-emerald-500/20 font-semibold text-emerald-300" : "bg-muted text-muted-foreground"}`;
    const titulo = melhor ? `${c.nome === "1win" ? "A 1win" : "A Velvet Spin"} paga mais que a 99play neste palpite` : `${c.nome === "1win" ? "1win" : "Velvet Spin"}: a 99play paga igual ou mais`;
    const t = <>{c.nome} {fmt(c.odd)}{melhor ? " ⬆" : ""}</>;
    return c.url ? <a key={c.nome} href={c.url} target="_blank" rel="noreferrer" title={`${titulo} — abrir na 1win`} className={`${cls} hover:underline`}>{t}</a>
      : <span key={c.nome} title={titulo} className={cls}>{t}</span>;
  })}</span>;
}

/** 99play + as outras duas casas, para listas que não mostravam a odd da 99play. */
export function TresCasas({ odd99, velvet }: { odd99?: number | null | undefined; velvet: number | OddAlternativa | undefined }) {
  const o = odd99 && odd99 > 1 ? odd99 : undefined;
  if (!o && !velvet) return null;
  return <span className="inline-flex flex-wrap items-center gap-1">
    {o && <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground" title="Odd da 99play">99play {fmt(o)}</span>}
    <SeloVelvet odd99={o ?? 0} velvet={velvet} />
  </span>;
}

/** Odd real da Velvet num mercado de jogador da NBA, com o valor (EV) pela chance do app já corrigida. */
export function SeloVelvetJogador({ velvet, chance }: { velvet: number | OddAlternativa | undefined; chance: number }) {
  const v = num(velvet);
  if (!v) return null;
  const casas = [...(v.velvet ? [["Velvet", v.velvet] as const] : []), ...(v.w1 ? [["1win", v.w1] as const] : [])];
  return <span className="inline-flex flex-wrap items-center justify-end gap-1">{casas.map(([nome, odd]) => {
    const ev = Math.round((chance / 100 * odd - 1) * 100);
    const bom = temValor(ev);
    return <span key={nome} title={`Odd real da ${nome === "1win" ? "1win" : "Velvet Spin"} para este mercado de jogador; EV = chance do app × odd − 1`}
      className={`rounded px-1.5 py-0.5 text-[11px] ${bom ? "bg-emerald-500/20 font-semibold text-emerald-300" : "bg-muted text-muted-foreground"}`}>
      {nome} {fmt(odd)} · {bom ? `EV +${ev}%` : "sem valor"}
    </span>;
  })}</span>;
}
