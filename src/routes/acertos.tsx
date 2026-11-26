import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { INTERVALO_ESTATISTICAS_MS, opcoesDeAtualizacao } from "@/lib/atualizacao";
import { INICIO_ESTATISTICAS_PALPITES } from "@/lib/acertos";
import { Prob } from "@/components/Prob";
import { consultarAcertosIA } from "@/lib/acertos.functions";

const inicioFormatado = INICIO_ESTATISTICAS_PALPITES.split("-").reverse().join("/");

export const Route = createFileRoute("/acertos")({
  head: () => ({
    meta: [
      { title: "Estatísticas dos palpites — Craque IA" },
      { name: "description", content: `Taxa de acerto dos palpites enviados pela IA desde ${inicioFormatado}.` },
      { property: "og:title", content: "Estatísticas dos palpites — Craque IA" },
      { property: "og:description", content: `Acompanhe somente os palpites enviados pela IA desde ${inicioFormatado}.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Acertos,
});

function Acertos() {
  const consultar = useServerFn(consultarAcertosIA);
  // A taxa de acerto se renova sozinha a cada 5 minutos, e ao voltar para a aba.
  const consulta = useQuery({
    queryKey: ["acertos-ia"],
    queryFn: () => consultar(),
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
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-6xl">Estatísticas dos palpites</h1>
          <p className="mt-3 text-muted-foreground">Palpites enviados pela IA desde {inicioFormatado}.</p>
        </header>
        {erro && <p className="text-center text-destructive">Não foi possível carregar.</p>}
        {!d && !erro && <p className="text-center text-muted-foreground">Carregando…</p>}
        {d && (
          <>
            <div className="grid grid-cols-3 gap-3">
              {[["Taxa de acerto", `${d.taxa}%`, `${d.acertos} de ${d.total} palpites`],
                ["Erros", String(d.total - d.acertos), "palpites"],
                ["Aguardando resultado", String(d.pendentes), "palpites"]].map(([t, v, s]) => (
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
                      <span><Prob prob={m.taxa} /> <span className="text-muted-foreground">({m.acertos}/{m.total})</span></span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="mt-6 space-y-3">
              {d.detalhes.length === 0 && <p className="text-center text-muted-foreground">Ainda não há resultados dos palpites enviados pela IA.</p>}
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
