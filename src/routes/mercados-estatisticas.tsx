import { createFileRoute, Link } from "@tanstack/react-router";
import { emReais } from "@/lib/apostas";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Prob } from "@/components/Prob";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { historicoMelhoresMercados } from "@/lib/palpites-dia.functions";
import { linhaDesempenho, type LinhaDesempenho } from "@/lib/desempenho";
import { TIPOS_MERCADO } from "@/lib/mercados-dia";

export const Route = createFileRoute("/mercados-estatisticas")({
  head: () => ({ meta: [{ title: "Estatísticas · Melhores mercados do dia — Craque IA" }, { name: "description", content: "Acerto, chance prometida, lucro e ROI dos palpites do ranking Melhores mercados do dia, por tipo de mercado." }] }),
  component: Pagina,
});

const num = (n: number) => String(n).replace(".", ",");
const pct = (n: number | null) => (n === null ? "—" : `${num(n)}%`);
const diaBR = (d: string) => { const t = new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }); return t.charAt(0).toUpperCase() + t.slice(1); };
type Item = { chance: number; odd: number; resultado: "ganhou" | "perdeu" | "anulada" | null };
const res = (r: Item["resultado"]) => (r === "ganhou" ? true : r === "perdeu" ? false : null);
const resumo = (nome: string, xs: Item[]) => linhaDesempenho(nome, "futebol", xs.map((x) => ({ prob: x.chance, ok: res(x.resultado), odd: x.odd })));

function Tabela({ titulo, linhas }: { titulo: string; linhas: LinhaDesempenho[] }) {
  if (!linhas.length) return null;
  return <section className="rounded-xl border border-border bg-card p-4">
    <h2 className="font-semibold text-foreground">{titulo}</h2>
    <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm">
      <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3"></th><th className="pr-3 text-right">Acertos</th><th className="pr-3 text-right">Acerto</th><th className="pr-3 text-right">Chance prometida</th><th className="pr-3 text-right">Lucro</th><th className="text-right">ROI</th></tr></thead>
      <tbody>{linhas.map((l) => <tr key={l.secao} className="border-t border-border text-foreground">
        <td className="py-1.5 pr-3 font-medium">{l.secao}</td>
        <td className="pr-3 text-right">{l.acertos}/{l.resolvidos}</td>
        <td className={`pr-3 text-right font-semibold ${l.acerto !== null && l.chanceMedia !== null && l.acerto >= l.chanceMedia - 3 ? "text-primary" : "text-destructive"}`}>{pct(l.acerto)}</td>
        <td className="pr-3 text-right">{pct(l.chanceMedia)}</td>
        <td className={`pr-3 text-right ${l.lucro > 0 ? "text-primary" : l.lucro < 0 ? "text-destructive" : ""}`}>{l.comOdd ? `${l.lucro > 0 ? "+" : ""}${num(l.lucro)} un. (${emReais(l.lucro)})` : "—"}</td>
        <td className="text-right">{l.roi === null ? "—" : `${l.roi > 0 ? "+" : ""}${num(l.roi)}%`}</td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}

function Conteudo() {
  const ler = useServerFn(historicoMelhoresMercados);
  const q = useQuery({ queryKey: ["melhores-mercados", "historico"], queryFn: () => ler(), refetchInterval: 5 * 60_000, refetchOnWindowFocus: true });
  if (q.isLoading) return <p className="text-center text-muted-foreground animate-pulse">Conferindo os palpites…</p>;
  if (q.isError || !q.data) return <p role="alert" className="text-center text-destructive">Não foi possível carregar agora. Tente de novo.</p>;
  const todos = q.data.dias.flatMap((d) => d.itens);
  if (!todos.length) return <p className="text-center text-muted-foreground">Nenhum palpite guardado ainda. Eles entram aqui quando a seção "Melhores mercados do dia" é aberta antes dos jogos.</p>;
  const geral = resumo("Todos", todos);
  const porTipo = TIPOS_MERCADO.map((t) => resumo(t, todos.filter((x) => x.tipo === t))).filter((l) => l.resolvidos > 0)
    .sort((a, b) => (b.roi ?? -999) - (a.roi ?? -999) || b.resolvidos - a.resolvidos);
  const faixas = [[70, 75], [75, 80], [80, 85], [85, 101]] as const;
  const porChance = faixas.map(([de, ate]) => resumo(ate > 100 ? `${de}%+` : `${de}–${ate - 1}%`, todos.filter((x) => x.chance >= de && x.chance < ate))).filter((l) => l.resolvidos > 0);
  const pendentes = todos.filter((x) => x.resultado === null).length;
  return <div className="space-y-4">
    <Tabela titulo="Geral" linhas={[geral]} />
    <Tabela titulo="Por tipo de mercado" linhas={porTipo} />
    <Tabela titulo="Por chance do app" linhas={porChance} />
    <p className="text-xs text-muted-foreground">Acerto em verde = perto do que o app prometeu (ou mais). Lucro apostando 1 unidade (R$ 25,00) em cada palpite, com a odd da 99play de quando foi guardado. {pendentes ? `${pendentes} aguardando resultado.` : ""} {geral.resolvidos < 60 ? "Com menos de 60 palpites conferidos, ainda pode ser sorte." : ""}</p>
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold text-foreground">Dia a dia</h2>
      <div className="mt-2 space-y-2">{q.data.dias.map((d) => { const s = resumo("dia", d.itens); return (
        <details key={d.data} className="rounded-lg border border-border">
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-2 text-sm"><span className="font-medium text-foreground">{diaBR(d.data)} <span className="text-xs text-muted-foreground">· {d.itens.length} palpites</span></span>
            <span className="text-foreground">{s.resolvidos ? `${s.acertos}/${s.resolvidos} acertos · ${s.lucro > 0 ? "+" : ""}${num(s.lucro)} un. (${emReais(s.lucro)})` : "Aguardando"}</span></summary>
          <ul className="divide-y divide-border border-t border-border">{d.itens.map((x) => <li key={`${x.fixture}-${x.mercado}`} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 text-sm">
            <div className="min-w-0"><p className="text-foreground"><strong>{x.mercado}</strong> <span className="text-[11px] text-muted-foreground">· {x.tipo}</span></p><p className="text-xs text-muted-foreground">{x.jogo} · odd {num(x.odd)} · EV +{x.ev}%</p></div>
            <span className="flex items-center gap-2"><Prob prob={Math.round(x.chance)} /><span className={x.resultado === "ganhou" ? "font-semibold text-primary" : x.resultado === "perdeu" ? "font-semibold text-destructive" : "text-xs text-muted-foreground"}>{x.resultado === "ganhou" ? "✓" : x.resultado === "perdeu" ? "✗" : x.resultado === "anulada" ? "anulada" : "aguardando"}</span></span>
          </li>)}</ul>
        </details>); })}</div>
    </section>
  </div>;
}

function Pagina() {
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">Estatísticas · 🏆 Melhores mercados do dia</h1>
      <p className="mt-1 text-sm text-muted-foreground">Palpites de futebol do ranking (chance 70%+ e EV 5%+), guardados antes dos jogos.</p>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para ver as estatísticas.</p><EntrarApostas /></div>
      : <Conteudo />}
  </main>;
}
