import { createFileRoute, Link } from "@tanstack/react-router";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { PanoramaPartida } from "@/components/PanoramaPartida";

export const Route = createFileRoute("/panorama")({
  validateSearch: (s: Record<string, unknown>): { jogo?: number } => (Number(s["jogo"]) > 0 ? { jogo: Number(s["jogo"]) } : {}),
  head: () => ({ meta: [{ title: "Panorama da partida — Craque IA" }, { name: "description", content: "A IA cruza todos os dados de uma partida de futebol e mostra um panorama completo do que pode acontecer." }] }),
  component: Pagina,
});

function Pagina() {
  const { jogo } = Route.useSearch();
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">🧠 Panorama da partida</h1>
      <p className="mt-1 text-sm text-muted-foreground">Escolha um jogo de futebol e a IA cruza todos os dados dele para mostrar o que pode acontecer.</p>
      <Link to="/panorama-estatisticas" className="mt-2 inline-block text-sm text-accent underline">📊 Estatísticas do panorama →</Link>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para usar o panorama (ele usa crédito de IA).</p><EntrarApostas /></div>
      : <PanoramaPartida {...(jogo ? { inicial: jogo } : {})} />}
  </main>;
}
