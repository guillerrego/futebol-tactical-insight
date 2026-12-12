import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { INTERVALO_ESTATISTICAS_MS, opcoesDeAtualizacao } from "@/lib/atualizacao";
import { INICIO_ESTATISTICAS_PALPITES } from "@/lib/acertos";
import { Prob } from "@/components/Prob";

const inicioFormatado = INICIO_ESTATISTICAS_PALPITES.split("-").reverse().join("/");

export const Route = createFileRoute("/acertos")({
  head: () => ({
    meta: [
      { title: "Histórico dos palpites — Craque IA" },
      { name: "description", content: `Taxa de acerto das oportunidades EV+ desde ${inicioFormatado}.` },
      { property: "og:title", content: "Histórico dos palpites — Craque IA" },
      { property: "og:description", content: `Acompanhe os acertos das oportunidades EV+ desde ${inicioFormatado}.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Acertos,
});

type Item = { nome: string; prob: number; ok: boolean };
type Dados = {
  total: number; acertos: number; taxa: number; pendentes: number;
  faixa: { total: number; acertos: number; taxa: number };
  mercados: { nome: string; total: number; acertos: number; taxa: number }[];
  detalhes: { data: string; liga: string; casa: string; fora: string; placar: string; itens: Item[]; naFaixa: boolean | null }[];
};

function Acertos() {
  // A taxa de acerto se renova sozinha a cada 5 minutos, e ao voltar para a aba.
  const consulta = useQuery({
    queryKey: ["acertos"],
    queryFn: async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data: sessao } = await supabase.auth.getSession();
      const token = sessao.session?.access_token;
      const r = await fetch("/api/acertos", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!r.ok) throw new Error("Falha ao carregar as estatísticas.");
      return (await r.json()) as Dados;
    },
    refetchInterval: INTERVALO_ESTATISTICAS_MS,
    ...opcoesDeAtualizacao,
    retry: 1,
  });
  const d = consulta.data ?? null;
  const erro = consulta.isError;
  return (
    <main className="pitch min-h-screen px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 text-center">
          <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</Link>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-6xl">Histórico dos palpites</h1>
          <p className="mt-3 text-muted-foreground">Acertos das oportunidades EV+ da 99play desde {inicioFormatado}.</p>
        </header>
        {erro && <p className="text-center text-destructive">Não foi possível carregar.</p>}
        {!d && !erro && <p className="text-center text-muted-foreground">Carregando…</p>}
        {d && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {[["Taxa de acerto", `${d.taxa}%`, `${d.acertos} de ${d.total} palpites`],
                ["Aguardando resultado", String(d.pendentes), "jogos"]].map(([t, v, s]) => (
                <div key={t} className="scoreboard rounded-xl border border-border bg-card p-4 text-center">
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">{t}</div>
                  <div className="font-display text-4xl text-primary">{v}</div>
                  <div className="text-xs text-muted-foreground">{s}</div>
                </div>
              ))}
            </div>
            {d.mercados.length > 0 && (
              <section className="mt-6 rounded-xl border border-border bg-card p-4">
                <h2 className="text-xs uppercase tracking-wider text-muted-foreground">Por mercado</h2>
                <ul className="mt-2 divide-y divide-border">
                  {d.mercados.map((m) => (
                    <li key={m.nome} className="flex items-center justify-between py-2 text-sm">
                      <span>{m.nome}</span>
                      <span><strong>{m.taxa}%</strong> <span className="text-muted-foreground">({m.acertos}/{m.total})</span></span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="mt-6 space-y-3">
              {d.detalhes.length === 0 && <p className="text-center text-muted-foreground">Ainda não há jogos encerrados com palpites salvos. Volte depois que os jogos de hoje terminarem.</p>}
              {d.detalhes.map((j, i) => (
                <article key={i} className="rounded-xl border border-border bg-card p-4">
                  <div className="flex justify-between text-xs text-muted-foreground"><span>{j.liga}</span><span>{j.data.slice(8, 10)}/{j.data.slice(5, 7)}</span></div>
                  <p className="mt-1 font-medium">{j.casa} <span className="font-display text-xl">{j.placar}</span> {j.fora}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {j.itens.map((it) => (
                      <span key={it.nome} className={`rounded-full px-3 py-1 text-sm ${it.ok ? "bg-primary text-primary-foreground" : "bg-destructive text-destructive-foreground"}`}>
                        {it.ok ? "✓" : "✗"} {it.nome} · <Prob prob={it.prob} sobrePrimario={it.ok} />
                      </span>
                    ))}
                    {j.naFaixa !== null && <span className="rounded-full border border-border px-3 py-1 text-sm">{j.naFaixa ? "✓" : "✗"} faixa de gols</span>}
                  </div>
                </article>
              ))}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
