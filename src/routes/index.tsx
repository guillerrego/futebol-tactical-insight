import { createFileRoute, Link } from "@tanstack/react-router";
import { JogosDoDia } from "@/components/JogosDoDia";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Craque IA — Melhores mercados dos jogos de hoje" },
      { name: "description", content: "Probabilidades e os melhores mercados de cada jogo do dia, com base em estatísticas." },
      { property: "og:title", content: "Craque IA — Jogos de hoje" },
      { property: "og:description", content: "Os melhores mercados com 75% ou mais de probabilidade, jogo a jogo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="pitch min-h-screen px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 text-center">
          <p className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</p>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-7xl">Jogos de hoje</h1>
          <p className="mt-4 text-muted-foreground">Probabilidades e os melhores mercados de cada jogo, com base nas estatísticas.</p>
          <Link to="/jogos" className="mt-3 inline-block text-sm text-accent underline">Outras datas →</Link>{" "}·{" "}<Link to="/acertos" className="mt-3 inline-block text-sm text-accent underline">Estatísticas dos palpites →</Link>{" "}·{" "}<Link to="/nba" className="mt-3 inline-block text-sm text-accent underline">NBA 🏀 →</Link>{" "}·{" "}<Link to="/apostas" className="mt-3 inline-block text-sm text-accent underline">Minhas apostas →</Link>
        </header>
        <JogosDoDia comData={false} />
      </div>
    </main>
  );
}
