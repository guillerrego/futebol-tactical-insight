import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/jogos")({
  head: () => ({
    meta: [
      { title: "Jogos do dia — Probabilidades | Craque IA" },
      { name: "description", content: "Probabilidades de vitória, empate e derrota dos jogos de hoje com base em estatísticas." },
      { property: "og:title", content: "Jogos do dia — Craque IA" },
      { property: "og:description", content: "As melhores probabilidades dos jogos de hoje nos principais campeonatos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Jogos,
});

type Jogo = {
  id: number; hora: string; status: string; liga: string; casa: string; casaLogo: string; fora: string; foraLogo: string;
  placar: string | null; percent: { casa: number; empate: number; fora: number }; dica: string | null; gols: string | null; melhor: number;
};

const traduz = (d: string) =>
  d.replace("Double chance", "Dupla chance").replace("Winner", "Vitória").replace(" or draw", " ou empate")
    .replace("Combo", "Combinado").replace("and target", "e").replace("goals", "gols").replace("Under", "Menos de").replace("Over", "Mais de");

function Jogos() {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [data, setData] = useState(hoje);
  const [jogos, setJogos] = useState<Jogo[] | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    setJogos(null); setErro("");
    fetch(`/api/jogos?data=${data}`).then((r) => r.json())
      .then((j) => (j.erro ? setErro(j.erro) : setJogos(j.jogos)))
      .catch(() => setErro("Erro de conexão."));
  }, [data]);

  return (
    <main className="pitch min-h-screen px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 text-center">
          <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</Link>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-6xl">Jogos do dia</h1>
          <p className="mt-3 text-muted-foreground">Ordenados pela maior probabilidade, com base nas estatísticas.</p>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="field mx-auto mt-4 w-48" />
        </header>
        {erro && <p className="text-center text-destructive">{erro}</p>}
        {!jogos && !erro && <p className="animate-pulse text-center text-muted-foreground">Calculando probabilidades…</p>}
        {jogos?.length === 0 && <p className="text-center text-muted-foreground">Nenhum jogo dos seus campeonatos nesta data.</p>}
        <div className="space-y-3">
          {jogos?.map((j) => {
            const opcoes = [["casa", j.casa], ["empate", "Empate"], ["fora", j.fora]] as const;
            return (
              <article key={j.id} className="rounded-2xl border border-border bg-card p-5 text-card-foreground">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{j.liga}</span>
                  <span>{j.placar ? `Encerrado · ${j.placar}` : new Date(j.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 font-display text-xl uppercase">
                  <span className="flex items-center gap-2"><img src={j.casaLogo} alt="" className="h-6 w-6" />{j.casa}</span>
                  <span className="text-accent">×</span>
                  <span className="flex items-center gap-2 text-right">{j.fora}<img src={j.foraLogo} alt="" className="h-6 w-6" /></span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {opcoes.map(([k, n]) => (
                    <div key={k} className={`rounded-lg border p-2 ${j.percent[k] === j.melhor && j.melhor > 0 ? "border-accent bg-accent/15" : "border-border"}`}>
                      <div className="truncate text-xs text-muted-foreground">{n}</div>
                      <div className="font-display text-2xl">{j.percent[k]}%</div>
                    </div>
                  ))}
                </div>
                {j.dica && <p className="mt-3 text-sm"><strong>Dica:</strong> {traduz(j.dica)}{j.gols ? ` · Gols: ${j.gols.startsWith("-") ? "menos de " + j.gols.slice(1) : "mais de " + j.gols.replace("+", "")}` : ""}</p>}
              </article>
            );
          })}
        </div>
        <p className="mt-8 text-center text-xs text-muted-foreground">Probabilidades são estimativas, não garantia de resultado.</p>
      </div>
    </main>
  );
}
