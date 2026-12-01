import { createFileRoute, Link } from "@tanstack/react-router";
import { JogosDoDia } from "@/components/JogosDoDia";
import { ConteudoNBA } from "@/components/NBA";
import { CupomFlutuante } from "@/components/CupomFlutuante";

type Aba = "futebol" | "nba";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { aba?: Aba } => (s["aba"] === "nba" ? { aba: "nba" } : {}),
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
  const { aba = "futebol" } = Route.useSearch();
  const navegar = Route.useNavigate();
  const abas: [Aba, string][] = [["futebol", "⚽ Futebol"], ["nba", "🏀 NBA"]];
  return (
    <main className="pitch min-h-screen px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 text-center">
          <p className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</p>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-7xl">Jogos de hoje</h1>
          <Link to="/apostas" className="mt-3 inline-block text-sm text-accent underline">Minhas apostas →</Link>
        </header>
        <div role="tablist" aria-label="Esporte" className="mx-auto mb-8 grid max-w-md grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1">
          {abas.map(([valor, nome]) => (
            <button key={valor} type="button" role="tab" aria-selected={aba === valor}
              onClick={() => void navegar({ search: valor === "futebol" ? {} : { aba: valor }, replace: true })}
              className={`rounded-lg px-4 py-3 font-display text-lg uppercase transition-colors ${aba === valor ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {nome}
            </button>
          ))}
        </div>
        {aba === "futebol" ? (
          <section role="tabpanel" aria-label="Futebol">
            <p className="mb-2 text-center text-muted-foreground">Probabilidades e os melhores mercados de cada jogo, com base nas estatísticas.</p>
            <p className="mb-6 text-center text-sm">
              <Link to="/jogos" className="text-accent underline">Outras datas →</Link>{" "}·{" "}<Link to="/acertos" className="text-accent underline">Estatísticas dos palpites →</Link>
            </p>
            <JogosDoDia comData={false} />
          </section>
        ) : (
          <section role="tabpanel" aria-label="NBA">
            <ConteudoNBA inicio />
          </section>
        )}
      </div>
      <CupomFlutuante />
    </main>
  );
}
