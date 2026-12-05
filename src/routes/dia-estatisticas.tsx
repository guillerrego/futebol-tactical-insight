import { createFileRoute, Link } from "@tanstack/react-router";
import { EstatisticasDia } from "@/components/PalpitesDoDia";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";

export const Route = createFileRoute("/dia-estatisticas")({
  head: () => ({ meta: [{ title: "Estatísticas do 4 do dia — Craque IA" }, { name: "description", content: "Acerto, chance prometida, lucro e ROI dos 4 palpites do dia." }] }),
  component: Pagina,
});

function Pagina() {
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" search={{ aba: "dia" }} className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">Estatísticas · 🎯 4 do dia</h1>
      <p className="mt-1 text-sm text-muted-foreground">Todos os dias desde o início, só palpites já conferidos.</p>
      <p className="mt-2 text-sm"><Link to="/apostas" search={{ origem: "dia" }} className="text-accent underline">Minhas apostas do 4 do dia →</Link></p>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para ver as estatísticas do 4 do dia.</p><EntrarApostas /></div>
      : <EstatisticasDia />}
  </main>;
}
