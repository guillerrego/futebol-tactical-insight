import { createFileRoute, Link } from "@tanstack/react-router";
import { emReais } from "@/lib/apostas";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { painelDesempenho } from "@/lib/desempenho.functions";
import { AMOSTRA_MINIMA_DESEMPENHO, type LinhaDesempenho } from "@/lib/desempenho";

export const Route = createFileRoute("/desempenho")({
  head: () => ({ meta: [{ title: "O que está dando lucro — Craque IA" }, { name: "description", content: "Acerto, lucro e ROI de cada seção do app, para saber onde focar." }] }),
  component: Pagina,
});

const num = (n: number) => String(n).replace(".", ",");
const pct = (n: number | null) => (n === null ? "—" : `${num(n)}%`);
const SELO: Record<LinhaDesempenho["veredito"], { texto: string; cls: string }> = {
  lucro: { texto: "✅ Dando lucro", cls: "bg-primary/15 text-primary" },
  prejuizo: { texto: "❌ Perdendo", cls: "bg-destructive/15 text-destructive" },
  "pouca-amostra": { texto: "⏳ Pouca amostra", cls: "bg-amber-500/15 text-amber-500" },
  "sem-odd": { texto: "Sem odd para lucro", cls: "bg-muted text-muted-foreground" },
  "sem-historico": { texto: "Sem histórico", cls: "bg-muted text-muted-foreground" },
};

function Conteudo() {
  const ler = useServerFn(painelDesempenho);
  const q = useQuery({ queryKey: ["painel-desempenho"], queryFn: () => ler(), staleTime: 5 * 60_000, refetchInterval: 10 * 60_000 });
  if (q.isLoading) return <p className="text-center text-muted-foreground animate-pulse">Conferindo o histórico de todas as seções… (pode levar alguns segundos)</p>;
  if (q.isError || !q.data) return <p role="alert" className="text-center text-destructive">Não foi possível carregar agora. Tente de novo.</p>;
  const comDados = q.data.linhas.filter((l) => l.veredito !== "sem-historico");
  const sem = q.data.linhas.filter((l) => l.veredito === "sem-historico");
  const foco = comDados.filter((l) => l.veredito === "lucro");
  const evitar = comDados.filter((l) => l.veredito === "prejuizo");
  return <div className="space-y-4">
    <section className="rounded-xl border-2 border-primary/50 bg-card p-4 text-sm">
      <h2 className="font-semibold text-foreground">Resumo</h2>
      <p className="mt-1 text-foreground"><strong className="text-primary">Focar:</strong> {foco.length ? foco.map((l) => l.secao).join(" · ") : `nenhuma seção ainda tem ${AMOSTRA_MINIMA_DESEMPENHO}+ palpites com lucro.`}</p>
      <p className="mt-1 text-foreground"><strong className="text-destructive">Evitar:</strong> {evitar.length ? evitar.map((l) => l.secao).join(" · ") : "nenhuma seção com prejuízo e amostra suficiente."}</p>
    </section>
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
        <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3">Seção</th><th className="pr-3 text-right">Conferidos</th><th className="pr-3 text-right">Acerto</th><th className="pr-3 text-right">Prometido</th><th className="pr-3 text-right">Lucro</th><th className="pr-3 text-right">ROI</th><th className="text-right"></th></tr></thead>
        <tbody>{comDados.map((l) => <tr key={l.secao} className="border-t border-border align-top text-foreground">
          <td className="py-2 pr-3"><span className="font-medium">{l.esporte === "nba" ? "🏀" : l.esporte === "ambos" ? "⚽🏀" : "⚽"} {l.secao}</span>{l.oddEstimada && <span className="block text-[11px] text-muted-foreground">odd estimada pela chance</span>}{l.nota && <span className="block text-[11px] text-muted-foreground">{l.nota}</span>}</td>
          <td className="py-2 pr-3 text-right">{l.acertos}/{l.resolvidos}</td>
          <td className={`py-2 pr-3 text-right font-semibold ${l.acerto !== null && l.chanceMedia !== null ? (l.acerto >= l.chanceMedia - 3 ? "text-primary" : "text-destructive") : ""}`}>{pct(l.acerto)}</td>
          <td className="py-2 pr-3 text-right">{pct(l.chanceMedia)}</td>
          <td className={`py-2 pr-3 text-right ${l.lucro > 0 ? "text-primary" : l.lucro < 0 ? "text-destructive" : ""}`}>{l.comOdd ? `${l.lucro > 0 ? "+" : ""}${num(l.lucro)} un. (${emReais(l.lucro)})` : "—"}</td>
          <td className="py-2 pr-3 text-right font-semibold">{l.roi === null ? "—" : `${l.roi > 0 ? "+" : ""}${num(l.roi)}%`}</td>
          <td className="py-2 text-right"><span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${SELO[l.veredito].cls}`}>{SELO[l.veredito].texto}</span></td>
        </tr>)}</tbody>
      </table></div>
      {sem.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Sem histórico guardado (não dá para medir): {sem.map((l) => l.secao).join(" · ")}.</p>}
    </section>
    <p className="text-xs text-muted-foreground">Lucro e ROI = apostando 1 unidade (R$ 25,00) em cada palpite conferido, na odd guardada (99play) ou, onde a casa não mostra odd para o app (jogadores da NBA), na odd estimada pela chance — então é aproximado. Acerto em verde = perto do que o app prometeu (ou mais). Veredito só com {AMOSTRA_MINIMA_DESEMPENHO}+ palpites conferidos; com menos de 100, ainda pode ser sorte. Os palpites antigos foram feitos com o filtro EV &gt; 0; a partir de 10/12/2026 o app só mostra EV de 5% ou mais. Atualizado às {new Date(q.data.geradoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}.</p>
  </div>;
}

function Pagina() {
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-4xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">📊 O que está dando lucro</h1>
      <p className="mt-1 text-sm text-muted-foreground">Cada seção do app, com o acerto real, o que foi prometido e o lucro. Foque no verde, evite o vermelho.</p>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para ver o painel.</p><EntrarApostas /></div>
      : <Conteudo />}
  </main>;
}
