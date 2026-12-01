import { createFileRoute } from "@tanstack/react-router";
import { ConteudoNBA } from "@/components/NBA";
import { CupomFlutuante } from "@/components/CupomFlutuante";

export const Route = createFileRoute("/nba")({
  head: () => ({
    meta: [
      { title: "NBA — Craque IA" },
      { name: "description", content: "Jogos da NBA com estatísticas dos últimos 15 jogos por equipe e desfalques da ESPN." },
      { property: "og:title", content: "NBA — Craque IA" },
      { property: "og:description", content: "Forma recente, pontos marcados e sofridos e cruzamento dos desfalques da NBA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PaginaNBA,
});

function PaginaNBA() {
  return <main className="mx-auto max-w-4xl px-4 py-8"><ConteudoNBA /><CupomFlutuante esporte="nba" /></main>;
}
