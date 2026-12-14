import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Prob } from "@/components/Prob";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { historicoTop8 } from "@/lib/palpites-dia.functions";
import { linhaDesempenho, type LinhaDesempenho } from "@/lib/desempenho";
import { linkEvento99 } from "@/lib/odds-99play";
import { emReais } from "@/lib/apostas";

/** Estatísticas do "🏆 As 8 mais favoráveis dos panoramas de hoje" (pedido do usuário em 14/12/2026), por esporte. */
export const Route = createFileRoute("/top8-estatisticas")({
  validateSearch: (s: Record<string, unknown>): { esporte?: "nba" } => (s["esporte"] === "nba" ? { esporte: "nba" } : {}),
  head: () => ({ meta: [{ title: "Estatísticas · As 8 mais favoráveis dos panoramas — Craque IA" }, { name: "description", content: "Acerto, lucro e ROI dos 8 palpites mais favoráveis escolhidos pela IA entre os panoramas do dia." }] }),
  component: Pagina,
});

const num = (n: number) => String(n).replace(".", ",");
const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const pct = (n: number | null) => (n === null ? "—" : `${num(n)}%`);
const diaBR = (d: string) => { const t = new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }); return t.charAt(0).toUpperCase() + t.slice(1); };
type Item = { chance: number; resultado: "ganhou" | "perdeu" | "anulada" | null; odd?: number };
const res = (r: Item["resultado"]) => (r === "ganhou" ? true : r === "perdeu" ? false : null);
const resumo = (nome: string, esporte: "futebol" | "nba", xs: Item[]) => linhaDesempenho(nome, esporte, xs.map((x) => ({ prob: x.chance, ok: res(x.resultado), odd: x.odd ?? null })));

function Tabela({ titulo, linhas }: { titulo: string; linhas: LinhaDesempenho[] }) {
  if (!linhas.length) return null;
  return <section className="rounded-xl border border-border bg-card p-4">
    <h2 className="font-semibold text-foreground">{titulo}</h2>
    <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm">
      <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3"></th><th className="pr-3 text-right">Acertos</th><th className="pr-3 text-right">Acerto</th><th className="pr-3 text-right">Chance prometida</th><th className="pr-3 text-right">Lucro (1 un. = R$ 25)</th><th className="text-right">ROI</th></tr></thead>
      <tbody>{linhas.map((l) => <tr key={l.secao} className="border-t border-border text-foreground">
        <td className="py-1.5 pr-3 font-medium">{l.secao}</td>
        <td className="pr-3 text-right">{l.acertos}/{l.resolvidos}</td>
        <td className={`pr-3 text-right font-semibold ${l.acerto !== null && l.chanceMedia !== null && l.acerto >= l.chanceMedia - 3 ? "text-primary" : "text-destructive"}`}>{pct(l.acerto)}</td>
        <td className="pr-3 text-right">{pct(l.chanceMedia)}</td>
        <td className={`pr-3 text-right ${l.lucro > 0 ? "text-primary" : l.lucro < 0 ? "text-destructive" : ""}`}>{l.comOdd ? <>{l.lucro > 0 ? "+" : ""}{num(l.lucro)} un. <span className="text-xs">({emReais(l.lucro)})</span></> : "—"}</td>
        <td className="text-right">{l.roi === null ? "—" : `${l.roi > 0 ? "+" : ""}${num(l.roi)}%`}</td>
      </tr>)}</tbody>
    </table></div>
  </section>;
}

function Conteudo({ esporte }: { esporte: "futebol" | "nba" }) {
  const ler = useServerFn(historicoTop8);
  const q = useQuery({ queryKey: ["top8", "historico", esporte], queryFn: () => ler({ data: { esporte } }), refetchInterval: 5 * 60_000, refetchOnWindowFocus: true });
  if (q.isLoading) return <p className="text-center text-muted-foreground animate-pulse">Conferindo os palpites…</p>;
  if (q.isError || !q.data) return <p role="alert" className="text-center text-destructive">Não foi possível carregar agora. Tente de novo.</p>;
  const todos = q.data.dias.flatMap((d) => d.itens);
  if (!todos.length) return <p className="text-center text-muted-foreground">Nenhum palpite guardado ainda. Eles entram aqui quando você gera o 🏆 Top 8 antes dos jogos.</p>;
  const geral = resumo("Todos", esporte, todos);
  const porConfianca = [resumo("Confiança alta", esporte, todos.filter((x) => x.confianca === "alta")), resumo("Confiança média", esporte, todos.filter((x) => x.confianca !== "alta"))].filter((l) => l.resolvidos > 0);
  const tipos = [...new Set(todos.map((x) => x.tipo))];
  const porTipo = tipos.map((t) => resumo(t, esporte, todos.filter((x) => x.tipo === t))).filter((l) => l.resolvidos > 0)
    .sort((a, b) => ((b.acerto ?? 0) - (b.chanceMedia ?? 0)) - ((a.acerto ?? 0) - (a.chanceMedia ?? 0)) || b.resolvidos - a.resolvidos);
  const faixas = [[0, 60], [60, 70], [70, 80], [80, 90], [90, 101]] as const;
  const porChance = faixas.map(([de, ate]) => resumo(ate > 100 ? `${de}%+` : de === 0 ? `até ${ate - 1}%` : `${de}–${ate - 1}%`, esporte, todos.filter((x) => x.chance >= de && x.chance < ate))).filter((l) => l.resolvidos > 0);
  const pendentes = todos.filter((x) => x.resultado === null).length;
  return <div className="space-y-4">
    <Tabela titulo="Geral" linhas={[geral]} />
    <Tabela titulo="Pela confiança da IA" linhas={porConfianca} />
    <Tabela titulo="Por tipo de mercado" linhas={porTipo} />
    <Tabela titulo="Por chance do app" linhas={porChance} />
    <p className="text-xs text-muted-foreground">Acerto em verde = perto do que o app prometeu (ou mais). Lucro = 1 unidade (R$ 25,00) em cada palpite, na odd da 99play de quando o panorama foi feito{esporte === "nba" ? " (odd de jogador é estimada)" : ""}. Conta a lista como estava no início de cada jogo: se você gerar o Top 8 de novo, só mudam os palpites de jogos que ainda não começaram. {pendentes ? `${pendentes} aguardando resultado.` : ""} {geral.resolvidos < 60 ? "Com menos de 60 palpites conferidos, ainda pode ser sorte." : ""}</p>
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold text-foreground">Dia a dia</h2>
      <div className="mt-2 space-y-2">{q.data.dias.map((d, i) => { const s = resumo("dia", esporte, d.itens); return (
        <details key={d.data} open={i === 0} className="rounded-lg border border-border">
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-2 text-sm"><span className="font-medium text-foreground">{diaBR(d.data)} <span className="text-xs text-muted-foreground">· {d.itens.length} palpites</span></span>
            <span className="text-foreground">{s.resolvidos ? `${s.acertos}/${s.resolvidos} acertos${s.comOdd ? ` · ${s.lucro > 0 ? "+" : ""}${num(s.lucro)} un.` : ""}` : "Aguardando"}</span></summary>
          <ul className="divide-y divide-border border-t border-border">{[...d.itens].sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora)).map((x) => <li key={`${x.fixture}-${x.mercado}`} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 text-sm">
            <div className="min-w-0">
              <p className="text-foreground"><strong>{x.mercado}</strong>{x.confianca === "alta" && <span className="ml-1 rounded bg-primary/20 px-1.5 py-0.5 text-[11px] font-semibold text-primary">confiança alta</span>}</p>
              <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)} · {x.tipo}</p>
            </div>
            <span className="flex items-center gap-2">{x.odd ? <span className="text-xs text-muted-foreground">odd {x.odd.toFixed(2).replace(".", ",")}{x.oddEstimada ? "*" : ""}</span> : null}<Prob prob={Math.round(x.chance)} />
              <a href={x.evento99 ? linkEvento99(x.evento99) : "https://99play.io/sports"} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a>
              <span className={x.resultado === "ganhou" ? "font-semibold text-primary" : x.resultado === "perdeu" ? "font-semibold text-destructive" : "text-xs text-muted-foreground"}>{x.resultado === "ganhou" ? "✓" : x.resultado === "perdeu" ? "✗" : x.resultado === "anulada" ? "anulada" : "aguardando"}</span></span>
          </li>)}</ul>
        </details>); })}</div>
    </section>
  </div>;
}

function Pagina() {
  const { esporte } = Route.useSearch();
  const e = esporte === "nba" ? "nba" : "futebol";
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">Estatísticas · 🏆 As 8 mais favoráveis dos panoramas · {e === "nba" ? "🏀 NBA" : "⚽ Futebol"}</h1>
      <div className="mt-3 inline-flex gap-1 rounded-lg border border-border p-1 text-sm">
        <Link to="/top8-estatisticas" className={`rounded px-3 py-1 ${e === "futebol" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>⚽ Futebol</Link>
        <Link to="/top8-estatisticas" search={{ esporte: "nba" }} className={`rounded px-3 py-1 ${e === "nba" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>🏀 NBA</Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Os 8 palpites que a IA escolheu entre os panoramas do dia, conferidos pelo placar.</p>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para ver as estatísticas.</p><EntrarApostas /></div>
      : <Conteudo esporte={e} />}
  </main>;
}
