import { createFileRoute, Link } from "@tanstack/react-router";
import { JogosDoDia } from "@/components/JogosDoDia";
import { CupomFlutuante } from "@/components/CupomFlutuante";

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

function Jogos() {
  return (
    <main className="pitch min-h-screen px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 text-center">
          <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</Link>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-6xl">Jogos do dia</h1>
          <p className="mt-3 text-muted-foreground">Ordenados pela maior probabilidade, com base nas estatísticas.</p>
        </header>
        <JogosDoDia />
      </div>
      <CupomFlutuante esporte="futebol" />
    </main>
  );
}
