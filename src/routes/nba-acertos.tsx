import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { historicoPalpitesNBA } from "@/lib/nba-palpites.functions";
import { resumoPorPeriodo } from "@/lib/nba-palpites";
import { Prob } from "@/components/Prob";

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
  const q = useQuery({ queryKey: ["nba", "historico-palpites"], queryFn: () => historicoPalpitesNBA(), refetchInterval: 5 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true });
  const lista = q.data ?? [];
  const periodos = resumoPorPeriodo(lista, hoje());
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 text-center">
        <Link to="/nba" className="font-display text-sm tracking-[0.3em] text-accent">← NBA</Link>
        <h1 className="mt-2 font-display text-4xl text-foreground">Histórico dos palpites</h1>
        <p className="mt-1 text-sm text-muted-foreground">Total de pontos · linha da 99play · conferido com o placar final da ESPN</p>
      </header>
      {q.isLoading && <p className="text-center text-muted-foreground">Carregando…</p>}
      {q.isError && <p className="text-center text-destructive">Não foi possível carregar o histórico.</p>}
      {q.data && <>
        <div className="mb-6 grid gap-3 sm:grid-cols-3">{periodos.map((p) => (
          <div key={p.nome} className="rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-xs text-muted-foreground">{p.nome}</p>
            <p className="mt-1 text-3xl font-bold text-foreground">{p.taxa === null ? "—" : `${p.taxa}%`}</p>
            <p className="text-xs text-muted-foreground">{p.acertos} acertos em {p.palpites} palpites</p>
          </div>))}
        </div>
        {lista.length === 0 ? <p className="text-center text-muted-foreground">Nenhum palpite guardado ainda. Eles entram quando aparecem na página da NBA antes do jogo começar.</p> :
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">{lista.map((p) => (
            <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3 text-sm">
              <div className="min-w-0"><p className="truncate text-foreground">{p.jogo}</p><p className="text-muted-foreground">{quando(p.hora)} · {p.resultado} · odd {p.odd.toFixed(2)} · <Prob prob={p.prob} /></p></div>
              <span className={p.ok === undefined ? "text-muted-foreground" : p.ok ? "font-semibold text-primary" : "font-semibold text-destructive"}>{p.ok === undefined ? "Aguardando" : `${p.ok ? "✓" : "✗"} ${p.total} pts`}</span>
            </li>))}
          </ul>}
      </>}
    </main>
  );
}
