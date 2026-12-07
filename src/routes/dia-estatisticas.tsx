import { createFileRoute, Link } from "@tanstack/react-router";
import { EstatisticasDia } from "@/components/PalpitesDoDia";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";

export const Route = createFileRoute("/dia-estatisticas")({
  head: () => ({ meta: [{ title: "Estatísticas das Certeiras do dia — Craque IA" }, { name: "description", content: "Acerto, chance prometida, lucro e ROI das Certeiras do dia (4 palpites por dia)." }] }),
  component: Pagina,
});

function Pagina() {
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" search={{ aba: "dia" }} className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">Estatísticas · 🎯 Certeiras do dia</h1>
      <p className="mt-1 text-sm text-muted-foreground">Todos os dias desde o início, só palpites já conferidos.</p>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para ver as estatísticas das Certeiras do dia.</p><EntrarApostas /></div>
      : <EstatisticasDia />}
  </main>;
}
