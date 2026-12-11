import { createFileRoute, Link } from "@tanstack/react-router";
import { JogosDoDia } from "@/components/JogosDoDia";
import { ConteudoNBA } from "@/components/NBA";
import { CupomFlutuante } from "@/components/CupomFlutuante";
import { PalpitesDoDia } from "@/components/PalpitesDoDia";

type Aba = "futebol" | "nba" | "dia";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { aba?: Aba; data?: string } => (s["aba"] === "nba" ? { aba: "nba" }
    : s["aba"] === "dia" ? { aba: "dia", ...(typeof s["data"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s["data"]) ? { data: s["data"] } : {}) } : {}),
  head: () => ({
    meta: [
      { title: "Craque IA — Melhores mercados dos jogos de hoje" },
      { name: "description", content: "Probabilidades e os melhores mercados de cada jogo do dia, no futebol e na NBA, com base em estatísticas." },
      { property: "og:title", content: "Craque IA — Jogos de hoje" },
      { property: "og:description", content: "Futebol e NBA: os melhores mercados de cada jogo, com base em estatísticas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const { aba = "futebol", data } = Route.useSearch();
  const navegar = Route.useNavigate();
  const abas: [Aba, string][] = [["futebol", "⚽ Futebol"], ["nba", "🏀 NBA"], ["dia", "🎯 Certeiras do dia"]];
  return (
    <main className="pitch min-h-screen px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 text-center">
          <p className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</p>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-7xl">Jogos de hoje</h1>
          <Link to="/desempenho" className="mt-3 inline-block rounded-md border border-primary/50 px-3 py-1 text-sm font-semibold text-primary hover:bg-primary/10">📊 O que está dando lucro →</Link>
        </header>
        <div className="mx-auto mb-8 grid max-w-2xl grid-cols-4 gap-1 rounded-xl border border-border bg-card p-1">
          <div role="tablist" aria-label="Esporte" className="col-span-3 grid grid-cols-3 gap-1">
            {abas.map(([valor, nome]) => (
              <button key={valor} type="button" role="tab" aria-selected={aba === valor}
                onClick={() => void navegar({ search: valor === "futebol" ? {} : { aba: valor }, replace: true })}
                className={`rounded-lg px-2 py-3 font-display text-base uppercase sm:text-lg transition-colors ${aba === valor ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {nome}
              </button>
            ))}
          </div>
          <a href="https://99play.io/sports" target="_blank" rel="noreferrer" aria-label="Abrir a 99play"
            className="flex items-center justify-center rounded-lg px-2 py-3 text-center font-display text-base uppercase text-muted-foreground transition-colors hover:text-foreground sm:text-lg">
            🎰 99play ↗
          </a>
        </div>
        {aba === "futebol" ? (
          <section role="tabpanel" aria-label="Futebol">
            <p className="mb-2 text-center text-muted-foreground">Probabilidades e os melhores mercados de cada jogo, com base nas estatísticas.</p>
            <p className="mb-4 text-center text-sm">
              <Link to="/acertos" className="text-accent underline">Histórico dos palpites →</Link>
            </p>
            <JogosDoDia />
          </section>
        ) : aba === "dia" ? (
          <section role="tabpanel" aria-label="Certeiras do dia">
            <PalpitesDoDia key={data ?? "hoje"} dataInicial={data} />
          </section>
        ) : (
          <section role="tabpanel" aria-label="NBA">
            <ConteudoNBA inicio />
          </section>
        )}
      </div>
      {aba === "dia" ? <CupomFlutuante origem="dia" /> : <CupomFlutuante esporte={aba === "nba" ? "nba" : "futebol"} />}
    </main>
  );
}
