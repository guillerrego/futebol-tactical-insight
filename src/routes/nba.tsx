import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { jogosNBA } from "@/lib/nba.functions";
import { mercadosNBA, totalPrevisto, chanceCasa, type JogoNBA } from "@/lib/nba";
import { Prob } from "@/components/Prob";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/nba")({
  head: () => ({
    meta: [
      { title: "NBA — Craque IA" },
      { name: "description", content: "Jogos da NBA com chance de vitória e mercados de pontos calculados pelas estatísticas da temporada." },
      { property: "og:title", content: "NBA — Craque IA" },
      { property: "og:description", content: "Probabilidades dos jogos da NBA a partir das campanhas e médias de pontos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PaginaNBA,
});

const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

function PaginaNBA() {
  const [data, setData] = useState(hoje);
  const q = useQuery({ queryKey: ["nba", data], queryFn: () => jogosNBA({ data: { data } }), refetchInterval: 60_000 });
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 text-center">
        <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</Link>
        <h1 className="mt-2 font-display text-4xl text-foreground">NBA</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chances calculadas pelas campanhas (casa/fora) e médias de pontos da temporada.</p>
        <div className="mx-auto mt-4 w-48"><Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} /></div>
      </header>
      {q.isLoading && <p className="text-center text-muted-foreground">Carregando jogos…</p>}
      {q.isError && <p className="text-center text-destructive">Não foi possível carregar os jogos da NBA.</p>}
      {q.data?.length === 0 && <p className="text-center text-muted-foreground">Nenhum jogo da NBA nesta data.</p>}
      <div className="space-y-4">{q.data?.map((j) => <Cartao key={j.id} j={j} />)}</div>
    </main>
  );
}

function Lado({ t, chance }: { t: JogoNBA["casa"]; chance: number }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-1 text-center">
      {t.logo && <img src={t.logo} alt="" className="h-12 w-12" loading="lazy" />}
      <span className="font-semibold text-foreground">{t.nome}</span>
      <span className="text-xs text-muted-foreground">{t.campanha || "—"} · {t.mediaPontos ? `${t.mediaPontos} pts/jogo` : "sem média"}</span>
      {t.placar !== undefined ? <span className="text-2xl font-bold text-foreground">{t.placar}</span> : <Prob prob={Math.round(chance * 100)} className="text-lg" />}
    </div>
  );
}

function Cartao({ j }: { j: JogoNBA }) {
  const pc = chanceCasa(j);
  const mercados = mercadosNBA(j).filter((m) => m.prob >= 75).sort((a, b) => b.prob - a.prob);
  const hora = new Date(j.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <p className="mb-3 text-center text-xs text-muted-foreground">{j.encerrado ? "Encerrado" : j.fora.placar !== undefined ? j.status : hora}</p>
      <div className="flex items-start gap-3">
        <Lado t={j.fora} chance={1 - pc} />
        <span className="pt-4 text-sm text-muted-foreground">@</span>
        <Lado t={j.casa} chance={pc} />
      </div>
      {j.casa.mediaPontos > 0 && <p className="mt-3 text-center text-xs text-muted-foreground">Total previsto: {Math.round(totalPrevisto(j))} pontos</p>}
      {mercados.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
          {mercados.map((m) => <li key={m.nome} className="flex justify-between text-foreground"><span>{m.nome}</span><Prob prob={m.prob} /></li>)}
        </ul>
      )}
    </article>
  );
}
