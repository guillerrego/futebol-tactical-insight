import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { historicoPalpitesNBA } from "@/lib/nba-palpites.functions";
import { historicoJogadoresNBA } from "@/lib/nba.functions";
import { chavePalpiteJogadorNBA, LIMITE_JOGADOR_NBA } from "@/lib/nba-jogadores";
import { chavePalpiteNBA, resumoPorPeriodo } from "@/lib/nba-palpites";
import { Prob } from "@/components/Prob";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/nba-acertos")({
  head: () => ({
    meta: [
      { title: "Histórico NBA — Craque IA" },
      { name: "description", content: "Histórico dos palpites de total de pontos da NBA com taxa de acerto por período." },
      { property: "og:title", content: "Histórico NBA — Craque IA" },
      { property: "og:description", content: "Palpites de total de pontos da NBA conferidos com o placar final." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PaginaHistoricoNBA,
});

const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const quando = (h: string) => new Date(h).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function PaginaHistoricoNBA() {
  const [filtro, setFiltro] = useState<"todos" | "principal" | "variacao" | "jogadores">("todos");
  const jogadores = filtro === "jogadores";
  const qTotais = useQuery({ queryKey: ["nba", "historico-palpites"], queryFn: () => historicoPalpitesNBA(), refetchInterval: 5 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true, enabled: !jogadores });
  const qJog = useQuery({ queryKey: ["nba", "historico-jogadores"], queryFn: () => historicoJogadoresNBA(), refetchInterval: 5 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true, enabled: jogadores });
  const q = jogadores ? qJog : qTotais;
  const lista = (qTotais.data ?? []).filter((p) => filtro === "todos" || (p.tipo ?? "principal") === filtro);
  const listaJog = qJog.data ?? [];
  const periodos = resumoPorPeriodo(jogadores ? listaJog : lista, hoje());
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 text-center">
        <Link to="/nba" className="font-display text-sm tracking-[0.3em] text-accent">← NBA</Link>
        <h1 className="mt-2 font-display text-4xl text-foreground">Histórico dos palpites</h1>
        <p className="mt-1 text-sm text-muted-foreground">Total de pontos da 99play e mercados de jogadores · resultado final da ESPN</p>
      </header>
      <div className="mb-5 flex flex-wrap justify-center gap-2" role="group" aria-label="Tipo de palpite">
        {([ ["todos", "Totais (todos)"], ["principal", "Linha principal"], ["variacao", "Variações"], ["jogadores", "Jogadores"] ] as const).map(([valor, nome]) => <Button key={valor} size="sm" variant={filtro === valor ? "default" : "outline"} aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}>{nome}</Button>)}
      </div>
      {q.isLoading && <p className="text-center text-muted-foreground">Carregando…</p>}
      {q.isError && <p className="text-center text-destructive">Não foi possível carregar o histórico.</p>}
      {q.data && <>
        <div className="mb-6 grid gap-3 sm:grid-cols-3">{periodos.map((p) => (
          <div key={p.nome} className="rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-xs text-muted-foreground">{p.nome}</p>
            <p className="mt-1 text-3xl font-bold text-foreground">{p.taxa === null ? "—" : <Prob prob={p.taxa} />}</p>
            <p className="text-xs text-muted-foreground">{p.acertos} acertos em {p.palpites} palpites</p>
            <p className="mt-1 text-xs text-muted-foreground">{p.jogos} jogos · {p.devolucoes} devoluções · {p.pendentes} aguardando</p>
          </div>))}
        </div>
        {jogadores ? (listaJog.length === 0 ? <p className="text-center text-muted-foreground">Nenhum palpite de jogador guardado ainda. Eles entram no histórico quando os mercados de jogadores de um jogo são abertos antes do início.</p> :
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">{listaJog.map((p) => (
            <li key={chavePalpiteJogadorNBA(p)} className="grid grid-cols-1 items-center gap-2 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0"><p className="text-foreground"><strong>{p.jogador}</strong> · {p.nome}</p><p className="text-xs text-accent">{p.time}</p><p className="text-muted-foreground">{quando(p.hora)} · {p.jogo} · <Prob prob={p.prob} /></p></div>
              <span className={p.ok === undefined ? "text-muted-foreground" : p.ok ? "font-semibold text-primary" : "font-semibold text-destructive"}>{p.devolucao ? "↔ Não jogou" : p.ok === undefined ? "Aguardando" : `${p.ok ? "✓" : "✗"} ${p.valor}`}</span>
            </li>))}
          </ul>) : lista.length === 0 ? <p className="text-center text-muted-foreground">Nenhum palpite guardado neste filtro.</p> :
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">{lista.map((p) => (
            <li key={chavePalpiteNBA(p)} className="grid grid-cols-1 items-center gap-2 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0"><p className="text-foreground">{p.jogo}</p><p className="text-xs text-accent">{p.tipo === "variacao" ? "Variação" : "Linha principal"}</p><p className="text-muted-foreground">{quando(p.hora)} · {p.resultado} · odd {p.odd.toFixed(2)} · <Prob prob={Math.round(p.prob * 10) / 10} /></p></div>
              <span className={p.ok === undefined ? "text-muted-foreground" : p.ok ? "font-semibold text-primary" : "font-semibold text-destructive"}>{p.devolucao ? `↔ ${p.total} pts · Devolução` : p.ok === undefined ? "Aguardando" : `${p.ok ? "✓" : "✗"} ${p.total} pts`}</span>
            </li>))}
          </ul>}
        {jogadores ? <p className="mt-4 text-xs text-muted-foreground">Jogadores: mercados de {LIMITE_JOGADOR_NBA}% ou mais guardados uma vez, antes do início, quando os mercados do jogo são abertos. Quem não entra em quadra é devolução e não conta na taxa; vários jogadores do mesmo jogo não são palpites independentes.</p> : <p className="mt-4 text-xs text-muted-foreground">Variações: recomendações de 70% ou mais registradas antes do início, a partir de agora. Devoluções não entram na taxa; várias linhas do mesmo jogo não são jogos independentes.</p>}
      </>}
    </main>
  );
}
