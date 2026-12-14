import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Prob } from "@/components/Prob";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { historicoPanorama, historicoPanoramaNBA } from "@/lib/palpites-dia.functions";
import { linhaDesempenho, type LinhaDesempenho } from "@/lib/desempenho";
import { TIPOS_MERCADO, tipoMercado } from "@/lib/mercados-dia";
import { linkEvento99 } from "@/lib/odds-99play";
import { emReais } from "@/lib/apostas";

export const Route = createFileRoute("/panorama-estatisticas")({
  validateSearch: (s: Record<string, unknown>): { esporte?: "nba" } => (s["esporte"] === "nba" ? { esporte: "nba" } : {}),
  head: () => ({ meta: [{ title: "Estatísticas · Panorama da partida — Craque IA" }, { name: "description", content: "Acerto e chance prometida dos palpites do Panorama da partida (IA), por tipo de mercado." }] }),
  component: Pagina,
});

const num = (n: number) => String(n).replace(".", ",");
const TIPOS_NBA = ["Jogadores", "Total do jogo", "Pontos do time", "Vencedor", "Handicap"] as const;
const tipoNBA = (m: string) => (/ · \d+\+ /.test(m) ? "Jogadores" : /^Vitória /.test(m) ? "Vencedor" : /^Handicap /.test(m) ? "Handicap" : /^.+: (Mais|Menos) de/i.test(m) ? "Pontos do time" : "Total do jogo");
const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const pct = (n: number | null) => (n === null ? "—" : `${num(n)}%`);
const diaBR = (d: string) => { const t = new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }); return t.charAt(0).toUpperCase() + t.slice(1); };
type Item = { chance: number; resultado: "ganhou" | "perdeu" | "anulada" | null; evento99?: number; odd?: number; oddEstimada?: boolean };
const res = (r: Item["resultado"]) => (r === "ganhou" ? true : r === "perdeu" ? false : null);
const resumo = (nome: string, xs: Item[]) => linhaDesempenho(nome, "futebol", xs.map((x) => ({ prob: x.chance, ok: res(x.resultado), odd: x.odd ?? null })));
/** NBA: os palpites de cada jogo como uma múltipla (todos com odd): acerta se nenhum perde; anulada conta odd 1. */
function multiplas(itens: (Item & { fixture: number })[]) {
  const por = new Map<number, Item[]>();
  for (const x of itens) por.set(x.fixture, [...(por.get(x.fixture) ?? []), x]);
  return [...por.values()].filter((xs) => xs.length >= 2 && xs.every((x) => x.odd)).map((xs) => {
    const perdeu = xs.some((x) => x.resultado === "perdeu"), pendente = xs.some((x) => x.resultado === null);
    const odd = xs.reduce((o, x) => o * (x.resultado === "anulada" ? 1 : x.odd!), 1);
    return { chance: Math.round(xs.reduce((p, x) => p * x.chance / 100, 1) * 1000) / 10, odd, resultado: (perdeu ? "perdeu" : pendente ? null : "ganhou") as Item["resultado"] };
  });
}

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

function Conteudo({ nba }: { nba: boolean }) {
  const lerFut = useServerFn(historicoPanorama), lerNBA = useServerFn(historicoPanoramaNBA);
  const q = useQuery({ queryKey: ["panorama", "historico", nba ? "nba" : "futebol"], queryFn: () => (nba ? lerNBA() : lerFut()), refetchInterval: 5 * 60_000, refetchOnWindowFocus: true });
  if (q.isLoading) return <p className="text-center text-muted-foreground animate-pulse">Conferindo os palpites…</p>;
  if (q.isError || !q.data) return <p role="alert" className="text-center text-destructive">Não foi possível carregar agora. Tente de novo.</p>;
  const todos = q.data.dias.flatMap((d) => d.itens);
  if (!todos.length) return <p className="text-center text-muted-foreground">Nenhum palpite guardado ainda. Eles entram aqui quando um panorama é gerado antes do jogo.</p>;
  const geral = resumo("Todos", todos);
  const tipo = (m: string) => (nba ? tipoNBA(m) : tipoMercado(m));
  const porTipo = (nba ? [...TIPOS_NBA] : [...TIPOS_MERCADO]).map((t) => resumo(t, todos.filter((x) => tipo(x.mercado) === t))).filter((l) => l.resolvidos > 0)
    .sort((a, b) => ((b.acerto ?? 0) - (b.chanceMedia ?? 0)) - ((a.acerto ?? 0) - (a.chanceMedia ?? 0)) || b.resolvidos - a.resolvidos);
  const faixas = [[0, 60], [60, 70], [70, 80], [80, 101]] as const;
  const porChance = faixas.map(([de, ate]) => resumo(ate > 100 ? `${de}%+` : de === 0 ? `até ${ate - 1}%` : `${de}–${ate - 1}%`, todos.filter((x) => x.chance >= de && x.chance < ate))).filter((l) => l.resolvidos > 0);
  const pendentes = todos.filter((x) => x.resultado === null).length;
  return <div className="space-y-4">
    <Tabela titulo="Geral" linhas={[geral, ...(nba ? [linhaDesempenho("Múltipla do panorama (3 juntos)", "nba", multiplas(todos).map((m) => ({ prob: m.chance, ok: res(m.resultado), odd: m.odd })))].filter((l) => l.resolvidos > 0) : [])]} />
    <Tabela titulo="Por tipo de mercado" linhas={porTipo} />
    <Tabela titulo="Por chance do app" linhas={porChance} />
    <p className="text-xs text-muted-foreground">Acerto em verde = perto do que o app prometeu (ou mais). Lucro = 1 unidade (R$ 25,00) em cada palpite, na odd da 99play de quando o panorama foi feito (panoramas antigos não têm odd e ficam só no acerto){nba ? "; odd de jogador é estimada" : ""}. Conta o último panorama feito antes de cada jogo (até 3 palpites por jogo). {pendentes ? `${pendentes} aguardando resultado.` : ""} {geral.resolvidos < 60 ? "Com menos de 60 palpites conferidos, ainda pode ser sorte." : ""}</p>
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold text-foreground">Dia a dia</h2>
      <div className="mt-2 space-y-2">{q.data.dias.map((d) => { const s = resumo("dia", d.itens); return (
        <details key={d.data} className="rounded-lg border border-border">
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-2 text-sm"><span className="font-medium text-foreground">{diaBR(d.data)} <span className="text-xs text-muted-foreground">· {new Set(d.itens.map((x) => x.fixture)).size} jogos, {d.itens.length} palpites</span></span>
            <span className="text-foreground">{s.resolvidos ? `${s.acertos}/${s.resolvidos} acertos` : "Aguardando"}</span></summary>
          <div className="space-y-2 border-t border-border p-2">{[...d.itens.reduce((m, x) => m.set(x.fixture, [...(m.get(x.fixture) ?? []), x]), new Map<number, typeof d.itens>())].sort((a, b) => Date.parse(a[1][0]!.hora) - Date.parse(b[1][0]!.hora) || a[1][0]!.jogo.localeCompare(b[1][0]!.jogo)).map(([fx, xs]) => { const sj = resumo("jogo", xs); return (
            <div key={fx} className="rounded-lg border border-border">
              <p className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-2 py-1.5 text-sm"><strong className="text-foreground">{xs[0]!.jogo}</strong>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">{hora(xs[0]!.hora)} · {sj.resolvidos ? `${sj.acertos}/${sj.resolvidos} acertos` : "aguardando"}
                  {/* Sem o id do jogo na 99play, o botão abre a página de esportes da 99play. */}
                  <a href={xs.find((x) => x.evento99)?.evento99 ? linkEvento99(xs.find((x) => x.evento99)!.evento99!) : "https://99play.io/sports"} target="_blank" rel="noreferrer" className="rounded border border-accent/60 px-1.5 py-0.5 font-semibold text-accent hover:bg-accent/10">99play ↗</a></span></p>
              <ul className="divide-y divide-border">{xs.map((x) => <li key={x.mercado} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 text-sm">
                <p className="min-w-0 text-foreground"><strong>{x.mercado}</strong> <span className="text-[11px] text-muted-foreground">· {tipo(x.mercado)}</span></p>
                <span className="flex items-center gap-2">{x.odd ? <span className="text-xs text-muted-foreground">odd {x.odd.toFixed(2).replace(".", ",")}{x.oddEstimada ? "*" : ""}</span> : null}<Prob prob={Math.round(x.chance)} /><span className={x.resultado === "ganhou" ? "font-semibold text-primary" : x.resultado === "perdeu" ? "font-semibold text-destructive" : "text-xs text-muted-foreground"}>{x.resultado === "ganhou" ? "✓" : x.resultado === "perdeu" ? "✗" : x.resultado === "anulada" ? "anulada" : "aguardando"}</span></span>
              </li>)}</ul>
            </div>); })}</div>
        </details>); })}</div>
    </section>
  </div>;
}

function Pagina() {
  const { esporte } = Route.useSearch();
  const nba = esporte === "nba";
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">Estatísticas · 🧠 Panorama da partida{nba ? " · NBA" : " · Futebol"}</h1>
      <div className="mt-3 inline-flex gap-1 rounded-lg border border-border p-1 text-sm">
        <Link to="/panorama-estatisticas" className={`rounded px-3 py-1 ${!nba ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>⚽ Futebol</Link>
        <Link to="/panorama-estatisticas" search={{ esporte: "nba" }} className={`rounded px-3 py-1 ${nba ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>🏀 NBA</Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Os "Palpites mais coerentes" que a IA deu no panorama de cada jogo, conferidos pelo placar.</p>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para ver as estatísticas.</p><EntrarApostas /></div>
      : <Conteudo nba={nba} />}
  </main>;
}
