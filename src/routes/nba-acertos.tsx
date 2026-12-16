import { NOMES_FATORES } from "@/lib/nba-retroteste";
import { createFileRoute, Link } from "@tanstack/react-router";
import { emReais } from "@/lib/apostas";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { historicoPalpitesNBA } from "@/lib/nba-palpites.functions";
import { historicoFormaNBA, historicoJogadoresNBA, historicoMultiplasNBA, historicoOdd50NBA } from "@/lib/nba.functions";
import { resumoFormaNBA } from "@/lib/nba-dois-jogos";
import { resumoOdd50 } from "@/lib/nba-odd50";
import { historicoCombinadasNBA } from "@/lib/nba-combinada.functions";
import { agruparPorDiaNBA, chavePalpiteJogadorNBA, LIMITE_JOGADOR_NBA } from "@/lib/nba-jogadores";
import { chavePalpiteNBA, resumoPorPeriodo } from "@/lib/nba-palpites";
import { Prob } from "@/components/Prob";
import { Button } from "@/components/ui/button";
import { calibracao, leituraCalibracao, resumoCalibracao } from "@/lib/calibracao";
import { historicoCalculadoraNBA, modeloTemporadaNBA } from "@/lib/nba-calculadora.functions";
import { resumoCalculadora } from "@/lib/nba-pontuacao";

export const Route = createFileRoute("/nba-acertos")({
  head: () => ({
    meta: [
      { title: "Histórico NBA — Craque IA" },
      { name: "description", content: "Histórico dos palpites de total de pontos da NBA com taxa de acerto por período." },
      { property: "og:title", content: "Histórico NBA — Craque IA" },
      { property: "og:description", content: "Palpites de total de pontos da NBA conferidos com o placar final." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { aba?: "calculadora" } => (s["aba"] === "calculadora" ? { aba: "calculadora" } : {}),
  component: PaginaHistoricoNBA,
});

const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const diaSemana = (d: string) => { const t = new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "UTC" }); return t.charAt(0).toUpperCase() + t.slice(1); };
const quando = (h: string) => new Date(h).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function PaginaHistoricoNBA() {
  const busca = Route.useSearch();
  const [filtro, setFiltro] = useState<"todos" | "principal" | "variacao" | "jogadores" | "forma" | "multiplas" | "odd50" | "combinadas" | "calculadora" | "calibracao">(busca.aba === "calculadora" ? "calculadora" : "todos");
  const calc = filtro === "calculadora";
  const calib = filtro === "calibracao";
  const forma = filtro === "forma";
  const jogadores = filtro === "jogadores" || forma;
  const odd50 = filtro === "odd50";
  const multiplas = filtro === "multiplas" || odd50;
  const combinadas = filtro === "combinadas";
  const qTotais = useQuery({ queryKey: ["nba", "historico-palpites"], queryFn: () => historicoPalpitesNBA(), refetchInterval: 2 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true, enabled: !jogadores && !multiplas && !combinadas && !calib });
  const qComb = useQuery({ queryKey: ["nba", "historico-combinadas"], queryFn: () => historicoCombinadasNBA(), refetchInterval: 2 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true, enabled: combinadas });
  const listaComb = qComb.data ?? [];
  const qJog = useQuery({ queryKey: ["nba", forma ? "historico-forma" : "historico-jogadores"], queryFn: () => (forma ? historicoFormaNBA() : historicoJogadoresNBA()), refetchInterval: 2 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true, enabled: jogadores });
  const qMult = useQuery({ queryKey: ["nba", odd50 ? "historico-odd50" : "historico-multiplas"], queryFn: () => (odd50 ? historicoOdd50NBA() : historicoMultiplasNBA()), refetchInterval: 2 * 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true, enabled: multiplas });
  const q = combinadas ? qComb : multiplas ? qMult : jogadores ? qJog : qTotais;
  const listaMult = qMult.data ?? [];
  const lista = (qTotais.data ?? []).filter((p) => filtro === "todos" || (p.tipo ?? "principal") === filtro);
  const listaJog = qJog.data ?? [];
  const periodos = resumoPorPeriodo(combinadas ? listaComb : multiplas ? listaMult : jogadores ? listaJog : lista, hoje());
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 text-center">
        <Link to="/nba" className="font-display text-sm tracking-[0.3em] text-accent">← NBA</Link>
        <h1 className="mt-2 font-display text-4xl text-foreground">Histórico dos palpites</h1>
        <p className="mt-1 text-sm text-muted-foreground">Total de pontos da 99play e mercados de jogadores · resultado final da ESPN</p>
      </header>
      <div className="mb-5 flex flex-wrap justify-center gap-2" role="group" aria-label="Tipo de palpite">
        {([ ["todos", "Totais (todos)"], ["principal", "Linha principal"], ["variacao", "Variações"], ["jogadores", "Jogadores"], ["forma", "Forma"], ["multiplas", "Múltiplas"], ["odd50", "Odd ~50"], ["combinadas", "Combinadas"], ["calculadora", "Calculadora"], ["calibracao", "Calibração"] ] as const).map(([valor, nome]) => <Button key={valor} size="sm" variant={filtro === valor ? "default" : "outline"} aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}>{nome}</Button>)}
      </div>
      {calib && <CalibracaoNBA />}
      {calc && <HistoricoCalculadora />}
      {!calib && !calc && q.isLoading && <p className="text-center text-muted-foreground">Carregando…</p>}
      {!calib && !calc && q.isError && <p className="text-center text-destructive">Não foi possível carregar o histórico.</p>}
      {!calib && !calc && q.data && <>
        <div className="mb-6 grid gap-3 sm:grid-cols-3">{periodos.map((p) => (
          <div key={p.nome} className="rounded-xl border border-border bg-card p-4 text-center">
            <p className="text-xs text-muted-foreground">{p.nome}</p>
            <p className="mt-1 text-3xl font-bold text-foreground">{p.taxa === null ? "—" : <Prob prob={p.taxa} />}</p>
            <p className="text-xs text-muted-foreground">{p.acertos} acertos em {p.palpites} palpites</p>
            <p className="mt-1 text-xs text-muted-foreground">{p.jogos} jogos · {p.devolucoes} devoluções · {p.pendentes} aguardando</p>
          </div>))}
        </div>
        {combinadas ? (listaComb.length === 0 ? <p className="text-center text-muted-foreground">Nenhuma múltipla combinada guardada ainda. A primeira montada em cada dia na página da NBA entra aqui.</p> :
          <ul className="space-y-3">{listaComb.map((m) => (
            <li key={m.id} className="rounded-xl border border-border bg-card p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground">{m.data.split("-").reverse().join("/")} · {m.pares.length} jogos · odd {m.odd.toFixed(2).replace(".", ",")} · <Prob prob={m.chance} /></p>
                <span className={m.ok === undefined ? "text-muted-foreground" : m.ok ? "font-semibold text-primary" : "font-semibold text-destructive"}>{m.devolucao ? "↔ Anulada" : m.ok === undefined ? "Aguardando" : m.ok ? "✓ Bateu" : "✗ Não bateu"}</span>
              </div>
              {m.pares.map((par) => <div key={par.eventoId} className="mt-2"><p className="text-xs text-accent">{par.jogo}</p>
                <ul className="space-y-1">{par.pernas.map((p) => <li key={p.nome} className="flex flex-wrap justify-between gap-2 text-muted-foreground">
                  <span className="text-foreground">{p.nome}</span>
                  <span className={p.ok === undefined ? "" : p.ok ? "text-primary" : "text-destructive"}>{p.devolucao ? "↔ Não jogou" : p.ok === undefined ? "Aguardando" : `${p.ok ? "✓" : "✗"} ${p.valor}`}</span>
                </li>)}</ul></div>)}
            </li>))}
          </ul>) : multiplas ? (listaMult.length === 0 ? <p className="text-center text-muted-foreground">{odd50 ? "Nenhuma múltipla odd ~50 guardada ainda. A primeira montada em cada dia na aba Jogadores da NBA entra aqui." : "Nenhuma múltipla guardada ainda. A primeira múltipla montada em cada dia na página da NBA entra aqui."}</p> :
          <>{odd50 && <ResumoOdd50 lista={listaMult} />}
          <ul className="space-y-3">{listaMult.map((m) => (
            <li key={m.id} className="rounded-xl border border-border bg-card p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground">{m.data.split("-").reverse().join("/")} · {m.pernas.length} pernas · odd estimada {m.oddEstimada.toFixed(2).replace(".", ",")} · <Prob prob={m.chance} /></p>
                <span className={m.ok === undefined ? "text-muted-foreground" : m.ok ? "font-semibold text-primary" : "font-semibold text-destructive"}>{m.devolucao ? "↔ Anulada" : m.ok === undefined ? "Aguardando" : m.ok ? "✓ Bateu" : "✗ Não bateu"}</span>
              </div>
              <ul className="mt-2 space-y-1">{m.pernas.map((p) => <li key={`${p.eventoId}-${p.jogadorId}-${p.estat}`} className="flex flex-wrap justify-between gap-2 text-muted-foreground">
                <span><span className="text-foreground">{p.jogador}</span> · {p.nome} · {p.jogo}</span>
                <span className={p.ok === undefined ? "" : p.ok ? "text-primary" : "text-destructive"}>{p.devolucao ? "↔ Não jogou" : p.ok === undefined ? "Aguardando" : `${p.ok ? "✓" : "✗"} ${p.valor}`}</span>
              </li>)}</ul>
            </li>))}
          </ul></>) : jogadores ? (listaJog.length === 0 ? <p className="text-center text-muted-foreground">{forma ? "Nenhum palpite da Forma no último jogo guardado ainda. Eles entram aqui quando você abre \"Ver os destaques\" (último jogo) na aba Jogadores antes dos jogos." : "Nenhum palpite de jogador guardado ainda. Eles entram no histórico quando os mercados de jogadores de um jogo são abertos antes do início."}</p> :
          <>{forma && <ResumoForma lista={listaJog} />}<div className="space-y-4">{agruparPorDiaNBA(listaJog).map((d, di) => (
            <details key={d.dia} open={di === 0} className="rounded-2xl border border-border bg-background/40">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3">
                <span className="font-semibold text-foreground">{diaSemana(d.dia)} <span className="text-xs font-normal text-muted-foreground">· {d.jogos.length} jogo{d.jogos.length === 1 ? "" : "s"} · {d.palpites} palpites</span></span>
                <span className={d.conferidos === 0 ? "text-xs text-muted-foreground" : "text-sm font-semibold text-foreground"}>{d.conferidos === 0 ? "Aguardando" : <>{d.acertos}/{d.conferidos} acertos · <Prob prob={d.taxa ?? 0} />{d.pendentes ? <span className="text-xs font-normal text-muted-foreground"> · {d.pendentes} aguardando</span> : null}</>}</span>
              </summary>
              <div className="space-y-3 p-3 pt-0">{d.jogos.map((g) => (
            <details key={g.id} className="rounded-xl border border-border bg-card">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span className="min-w-0"><span className="font-semibold text-foreground">{g.jogo}</span> <span className="text-xs text-muted-foreground">· {quando(g.hora)} · {g.palpites.length} palpites</span></span>
                <span className={g.conferidos === 0 ? "text-xs text-muted-foreground" : g.acertos === g.conferidos ? "font-semibold text-primary" : "font-semibold text-foreground"}>{g.conferidos === 0 ? "Aguardando" : `${g.acertos}/${g.conferidos} acertos${g.pendentes ? ` · ${g.pendentes} aguardando` : ""}`}</span>
              </summary>
              <ul className="divide-y divide-border border-t border-border">{g.palpites.map((p) => (
                <li key={chavePalpiteJogadorNBA(p)} className="grid grid-cols-1 items-center gap-2 px-3 py-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="min-w-0"><p className="text-foreground"><strong>{p.jogador}</strong> · {p.nome}</p><p className="text-xs text-muted-foreground"><span className="text-accent">{p.time}</span> · <Prob prob={p.prob} /></p></div>
                  <span className={p.ok === undefined ? "text-muted-foreground" : p.ok ? "font-semibold text-primary" : "font-semibold text-destructive"}>{p.devolucao ? "↔ Não jogou" : p.ok === undefined ? "Aguardando" : `${p.ok ? "✓" : "✗"} ${p.valor}`}</span>
                </li>))}
              </ul>
            </details>))}</div>
            </details>))}
          </div></>) : lista.length === 0 ? <p className="text-center text-muted-foreground">Nenhum palpite guardado neste filtro.</p> :
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">{lista.map((p) => (
            <li key={chavePalpiteNBA(p)} className="grid grid-cols-1 items-center gap-2 p-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0"><p className="text-foreground">{p.jogo}</p><p className="text-xs text-accent">{p.tipo === "variacao" ? "Variação" : "Linha principal"}</p><p className="text-muted-foreground">{quando(p.hora)} · {p.resultado} · odd {p.odd.toFixed(2)} · <Prob prob={Math.round(p.prob * 10) / 10} /></p></div>
              <span className={p.ok === undefined ? "text-muted-foreground" : p.ok ? "font-semibold text-primary" : "font-semibold text-destructive"}>{p.devolucao ? `↔ ${p.total} pts · Devolução` : p.ok === undefined ? "Aguardando" : `${p.ok ? "✓" : "✗"} ${p.total} pts`}</span>
            </li>))}
          </ul>}
        {forma ? <p className="mt-4 text-xs text-muted-foreground">Forma: o mercado em que cada jogador principal mais passou da média no último jogo, guardado uma vez antes do jogo quando a seção "Forma no último jogo" é aberta. Odds estimadas pela chance, então o lucro é aproximado. Quem não entra em quadra é devolução.</p> : odd50 ? <p className="mt-4 text-xs text-muted-foreground">Odd ~50: a primeira múltipla do dia (principais jogadores repetindo o último jogo), guardada antes dos jogos. Odds estimadas pela chance (a 99play não mostra odd de jogador para o app), então o lucro é aproximado. Perna de quem não jogou é anulada e sai da odd.</p> : combinadas ? <p className="mt-4 text-xs text-muted-foreground">Combinadas: a primeira múltipla combinada do dia (em cada jogo, jogador + pontos do time ou total), guardada antes dos jogos. Perna de quem não jogou é anulada; a múltipla bate se todas as outras baterem.</p> : multiplas ? <p className="mt-4 text-xs text-muted-foreground">Múltiplas: a primeira múltipla do dia (jogadores com 80% ou mais, odd entre 1,45 e 1,85; antes de 06/12/2026 eram 3 ou 4 pernas), guardada antes dos jogos. Perna de quem não jogou é anulada, como a casa costuma fazer; a múltipla bate se todas as outras pernas baterem.</p> : jogadores ? <p className="mt-4 text-xs text-muted-foreground">Jogadores: mercados de {LIMITE_JOGADOR_NBA}% ou mais guardados uma vez, antes do início, quando os mercados do jogo são abertos. Quem não entra em quadra é devolução e não conta na taxa; vários jogadores do mesmo jogo não são palpites independentes.</p> : <p className="mt-4 text-xs text-muted-foreground">Variações: recomendações de 70% ou mais registradas antes do início, a partir de agora. Devoluções não entram na taxa; várias linhas do mesmo jogo não são jogos independentes.</p>}
      </>}
    </main>
  );
}

/** O app disse X% — quantas vezes acertou? Totais (principal e variações) e jogadores, separados. */
function CalibracaoNBA() {
  const opcoes = { refetchInterval: 2 * 60_000, refetchOnWindowFocus: true } as const;
  const qT = useQuery({ queryKey: ["nba", "historico-palpites"], queryFn: () => historicoPalpitesNBA(), ...opcoes });
  const qJ = useQuery({ queryKey: ["nba", "historico-jogadores"], queryFn: () => historicoJogadoresNBA(), ...opcoes });
  if (qT.isLoading || qJ.isLoading) return <p className="text-center text-muted-foreground">Carregando…</p>;
  if (qT.isError || qJ.isError) return <p className="text-center text-destructive">Não foi possível carregar o histórico.</p>;
  const grupos = [
    { nome: "Jogadores", lista: qJ.data ?? [] },
    { nome: "Total de pontos · linha principal", lista: (qT.data ?? []).filter((p) => (p.tipo ?? "principal") === "principal") },
    { nome: "Total de pontos · variações", lista: (qT.data ?? []).filter((p) => p.tipo === "variacao") },
  ];
  return <div className="space-y-5">
    <p className="text-center text-sm text-muted-foreground">Se o app diz 80%, deveria acertar perto de 80 em cada 100. Aqui você vê se isso acontece. Só palpites já conferidos; devoluções ficam de fora.</p>
    {grupos.map((g) => {
      const r = resumoCalibracao(g.lista);
      const faixas = calibracao(g.lista);
      return <section key={g.nome} className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold text-foreground">{g.nome}</h2>
        {!r ? <p className="mt-2 text-sm text-muted-foreground">Nenhum palpite conferido ainda.</p> : <>
          <p className="mt-1 text-sm text-foreground">O app disse em média <strong>{r.prevista.toFixed(1).replace(".", ",")}%</strong> · acertou <strong>{r.real.toFixed(1).replace(".", ",")}%</strong> em {r.palpites} palpites <span className={r.diferenca < -2 ? "text-destructive" : r.diferenca > 2 ? "text-primary" : "text-muted-foreground"}>({r.diferenca > 0 ? "+" : ""}{r.diferenca.toFixed(1).replace(".", ",")} pontos)</span></p>
          <p className="text-xs text-muted-foreground">{leituraCalibracao(r)}</p>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-xs">
            <thead className="text-muted-foreground"><tr><th className="py-2 pr-3">Chance do app</th><th className="pr-3">Palpites</th><th className="pr-3">Prometido</th><th className="pr-3">Acertou</th><th>Diferença</th></tr></thead>
            <tbody>{faixas.map((f) => <tr key={f.nome} className="border-t border-border text-foreground">
              <td className="py-2 pr-3">{f.nome}</td><td className="pr-3">{f.palpites}</td><td className="pr-3">{f.prevista.toFixed(1).replace(".", ",")}%</td>
              <td className="pr-3">{f.real === null ? "—" : `${f.real.toFixed(1).replace(".", ",")}%`} <span className="text-muted-foreground">({f.acertos}/{f.palpites})</span></td>
              <td className={f.diferenca !== null && f.diferenca < -2 ? "text-destructive" : f.diferenca !== null && f.diferenca > 2 ? "text-primary" : ""}>{f.diferenca === null ? "—" : `${f.diferenca > 0 ? "+" : ""}${f.diferenca.toFixed(1).replace(".", ",")}`}</td>
            </tr>)}</tbody>
          </table></div>
        </>}
      </section>;
    })}
    <p className="text-xs text-muted-foreground">Com menos de 30 palpites numa faixa, a diferença pode ser só sorte. Acertar bem não garante lucro: compare com a odd que você pega em Minhas apostas.</p>
  </div>;
}

const pctBR = (n: number | null) => (n === null ? "—" : `${String(n).replace(".", ",")}%`);

/** Estatísticas da múltipla odd ~50: acerto, lucro (odd estimada), pernas e acerto por selo da linha. */
function ResumoOdd50({ lista }: { lista: Parameters<typeof resumoOdd50>[0] }) {
  const r = resumoOdd50(lista);
  const selo = { boa: "✓ Linha boa", apertada: "~ Linha apertada", arriscada: "✗ Linha arriscada" } as const;
  return <section className="mb-4 rounded-xl border-2 border-amber-500/60 bg-amber-500/10 p-4 text-sm">
    <h2 className="font-semibold text-foreground">Estatísticas · Múltipla odd ~50</h2>
    {r.multiplas === 0 ? <p className="mt-1 text-muted-foreground">Nenhuma múltipla conferida ainda{r.pendentes ? ` (${r.pendentes} aguardando)` : ""}.</p> : <>
      <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[420px] text-left">
        <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3"></th><th className="pr-3 text-right">Conferidas</th><th className="pr-3 text-right">Acerto</th><th className="pr-3 text-right">Chance prometida</th><th className="text-right">Odd média</th></tr></thead>
        <tbody>
          <tr className="border-t border-border text-foreground"><td className="py-1.5 pr-3 font-medium">Múltiplas</td><td className="pr-3 text-right">{r.bateram}/{r.multiplas}</td><td className="pr-3 text-right font-semibold">{pctBR(r.taxa)}</td><td className="pr-3 text-right">{pctBR(r.chanceMedia)}</td><td className="text-right">{r.oddMedia === null ? "—" : String(r.oddMedia).replace(".", ",")}</td></tr>
          <tr className="border-t border-border text-foreground"><td className="py-1.5 pr-3 font-medium">Pernas</td><td className="pr-3 text-right">{r.pernasAcertos}/{r.pernas}</td><td className="pr-3 text-right font-semibold">{pctBR(r.pernasTaxa)}</td><td className="pr-3 text-right">{pctBR(r.pernasChance)}</td><td className="text-right">—</td></tr>
        </tbody>
      </table></div>
      <p className="mt-2 text-foreground">Lucro apostando 1 unidade (R$ 25,00) em cada: <strong className={r.lucro > 0 ? "text-primary" : r.lucro < 0 ? "text-destructive" : ""}>{r.lucro > 0 ? "+" : ""}{String(r.lucro).replace(".", ",")} un. ({emReais(r.lucro)})</strong> · ROI <strong>{r.roi === null ? "—" : `${r.roi > 0 ? "+" : ""}${String(r.roi).replace(".", ",")}%`}</strong>{r.pendentes ? <span className="text-xs text-muted-foreground"> · {r.pendentes} aguardando</span> : null}{r.anuladas ? <span className="text-xs text-muted-foreground"> · {r.anuladas} anulada{r.anuladas === 1 ? "" : "s"}</span> : null}</p>
      {r.porSelo.some((x) => x.pernas > 0) && <p className="mt-1 text-xs text-muted-foreground">Pernas por selo: {r.porSelo.filter((x) => x.pernas > 0).map((x) => `${selo[x.avaliacao]} ${x.acertos}/${x.pernas} (${pctBR(x.taxa)})`).join(" · ")}</p>}
      <p className="mt-1 text-xs text-muted-foreground">Com odd ~50, a chance de cada múltipla é de ~2%: dá para passar muitos dias sem acertar. {r.multiplas < 50 ? "Com menos de 50 múltiplas, o lucro ainda é mais sorte do que método." : ""}</p>
    </>}
  </section>;
}

/** Estatísticas da "Forma no último jogo": acerto × chance, lucro pela odd estimada e acerto por faixa de destaque. */
function ResumoForma({ lista }: { lista: Parameters<typeof resumoFormaNBA>[0] }) {
  const r = resumoFormaNBA(lista);
  return <section className="mb-4 rounded-xl border-2 border-primary/50 bg-primary/5 p-4 text-sm">
    <h2 className="font-semibold text-foreground">Estatísticas · 🔥 Forma no último jogo</h2>
    {r.palpites === 0 ? <p className="mt-1 text-muted-foreground">Nenhum palpite conferido ainda{r.pendentes ? ` (${r.pendentes} aguardando)` : ""}.</p> : <>
      <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[420px] text-left">
        <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3"></th><th className="pr-3 text-right">Palpites</th><th className="pr-3 text-right">Acerto</th><th className="pr-3 text-right">Chance prometida</th><th className="text-right">Odd média</th></tr></thead>
        <tbody>
          <tr className="border-t border-border text-foreground"><td className="py-1.5 pr-3 font-medium">Todos</td><td className="pr-3 text-right">{r.acertos}/{r.palpites}</td><td className={`pr-3 text-right font-semibold ${r.taxa !== null && r.chanceMedia !== null && r.taxa >= r.chanceMedia - 3 ? "text-primary" : "text-destructive"}`}>{pctBR(r.taxa)}</td><td className="pr-3 text-right">{pctBR(r.chanceMedia)}</td><td className="text-right">{r.oddMedia === null ? "—" : `~${String(r.oddMedia).replace(".", ",")}`}</td></tr>
          {r.porFaixa.filter((f) => f.palpites > 0).map((f) => <tr key={f.nome} className="border-t border-border text-foreground"><td className="py-1.5 pr-3 text-muted-foreground">Último jogo {f.nome} da média</td><td className="pr-3 text-right">{f.acertos}/{f.palpites}</td><td className="pr-3 text-right font-semibold">{pctBR(f.taxa)}</td><td className="pr-3 text-right">—</td><td className="text-right">—</td></tr>)}
        </tbody>
      </table></div>
      <p className="mt-2 text-foreground">Lucro apostando 1 unidade (R$ 25,00) em cada (odd estimada): <strong className={r.lucro > 0 ? "text-primary" : r.lucro < 0 ? "text-destructive" : ""}>{r.lucro > 0 ? "+" : ""}{String(r.lucro).replace(".", ",")} un. ({emReais(r.lucro)})</strong> · ROI <strong>{r.roi === null ? "—" : `${r.roi > 0 ? "+" : ""}${String(r.roi).replace(".", ",")}%`}</strong>{r.pendentes ? <span className="text-xs text-muted-foreground"> · {r.pendentes} aguardando</span> : null}{r.devolucoes ? <span className="text-xs text-muted-foreground"> · {r.devolucoes} não jogaram</span> : null}</p>
      <p className="mt-1 text-xs text-muted-foreground">Acerto em verde = perto do que o app prometeu (ou mais). {r.palpites < 60 ? "Com menos de 60 palpites conferidos, ainda pode ser sorte." : ""}</p>
    </>}
  </section>;
}

/** Aba "Calculadora": acerto do total esperado pela calculadora (ritmo + eficiência) e do lado indicado na linha da 99play. */
function HistoricoCalculadora() {
  const q = useQuery({ queryKey: ["nba", "historico-calculadora"], queryFn: () => historicoCalculadoraNBA(), refetchInterval: 2 * 60_000, refetchOnWindowFocus: true });
  const n = (x: number | null) => (x === null ? "—" : String(x).replace(".", ","));
  if (q.isLoading) return <p className="text-center text-muted-foreground">Carregando…</p>;
  if (q.isError || !q.data) return <p className="text-center text-destructive">Não foi possível carregar o histórico.</p>;
  if (!q.data.length) return <p className="text-center text-muted-foreground">Nenhum jogo guardado ainda. Eles entram aqui quando a aba Pontuação é aberta antes dos jogos.</p>;
  const r = resumoCalculadora(q.data);
  const linha = (nome: string, l: ReturnType<typeof resumoCalculadora>["todos"]) => <tr className="border-t border-border text-foreground"><td className="py-1.5 pr-3 font-medium">{nome}</td><td className="pr-3 text-right">{l.acertos}/{l.palpites}</td>
    <td className={`pr-3 text-right font-semibold ${l.acerto !== null && l.chanceMedia !== null ? (l.acerto >= l.chanceMedia - 3 ? "text-primary" : "text-destructive") : ""}`}>{l.acerto === null ? "—" : `${n(l.acerto)}%`}</td>
    <td className="pr-3 text-right">{l.chanceMedia === null ? "—" : `${n(l.chanceMedia)}%`}</td><td className={`pr-3 text-right ${l.lucro > 0 ? "text-primary" : l.lucro < 0 ? "text-destructive" : ""}`}>{l.lucro > 0 ? "+" : ""}{n(l.lucro)} un. <span className="text-xs">({emReais(l.lucro)})</span></td><td className="text-right">{l.roi === null ? "—" : `${l.roi > 0 ? "+" : ""}${n(l.roi)}%`}</td></tr>;
  return <div className="space-y-4">
    <section className="rounded-xl border-2 border-primary/50 bg-card p-4 text-sm">
      <h2 className="font-semibold text-foreground">Acerto da calculadora</h2>
      <p className="mt-1 text-foreground">{r.jogos} jogos conferidos · erro médio do total esperado: <strong>{n(r.erroMedio)} pontos</strong> · dentro da variação prevista: <strong>{r.dentroDesvio === null ? "—" : `${n(r.dentroDesvio)}%`}</strong>{r.pendentes ? <span className="text-xs text-muted-foreground"> · {r.pendentes} aguardando</span> : null}</p>
      <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm">
        <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3">Lado indicado na linha da 99play</th><th className="pr-3 text-right">Acertos</th><th className="pr-3 text-right">Acerto</th><th className="pr-3 text-right">Prometido</th><th className="pr-3 text-right">Lucro</th><th className="text-right">ROI</th></tr></thead>
        <tbody>{linha("Todos", r.todos)}{linha("Só chance 60%+", r.chance60)}</tbody>
      </table></div>
      <p className="mt-2 text-xs text-muted-foreground">Erro médio = quanto o total real ficou, em média, longe do total esperado. "Dentro da variação" deveria ficar perto de 68% se a variação usada estiver certa. Lucro com 1 unidade na odd da 99play guardada. Com menos de 60 jogos, ainda pode ser sorte.</p>
    </section>
    {(() => { const c = r.comparacao; const melhor = (a: number | null, b: number | null) => (a === null || b === null ? null : b < a ? "recente" : b > a ? "normal" : "empate"); const mt = melhor(c.erroTotalNormal, c.erroTotalRecente), mp = melhor(c.erroTimeNormal, c.erroTimeRecente); return (
    <section className="rounded-xl border border-border bg-card p-4 text-sm">
      <h2 className="font-semibold text-foreground">🧪 Teste: conta normal × com fase recente</h2>
      <p className="text-xs text-muted-foreground">A "fase recente" junta 35% da forma dos últimos 10 jogos de cada time (pontos feitos e sofridos, os mais novos pesando mais) à conta normal da temporada. As duas versões são guardadas antes do jogo; quem errar menos fica.</p>
      <p className="mt-2 text-xs text-muted-foreground">🧪 Versão completa (teste desde 15/12/2026, a pedido): casa e fora, cansaço (jogo no dia seguinte e viagem), confronto direto e movimento da linha da 99play. {c.jogosCompleta ? <>Erro médio do total: conta normal <strong className={(c.erroTotalNormalC ?? 0) <= (c.erroTotalCompleta ?? 0) ? "text-primary" : "text-foreground"}>{n(c.erroTotalNormalC)}</strong> × completa <strong className={(c.erroTotalCompleta ?? 0) < (c.erroTotalNormalC ?? 0) ? "text-primary" : "text-foreground"}>{n(c.erroTotalCompleta)}</strong> pontos; a completa chegou mais perto em {c.completaMaisPerto} de {c.jogosCompleta} jogos.</> : "Ainda nenhum jogo conferido com a versão completa."}</p>
      <p className="mt-2 text-xs text-muted-foreground">🤖 IA da calculadora (desde 16/12/2026; analisa cada jogo 30 min a 3 h antes, com as contas, as linhas da 99play e este histórico): {c.jogosIA ? <>erro médio do total <strong className="text-foreground">{n(c.erroTotalIA)}</strong> × conta normal {n(c.erroTotalNormalIA)} pontos{c.ladosIA ? <> · lado escolhido: <strong className="text-foreground">{c.acertosIA}/{c.ladosIA}</strong> certos, lucro <strong className={c.lucroIA >= 0 ? "text-primary" : "text-destructive"}>{c.lucroIA > 0 ? "+" : ""}{n(c.lucroIA)} un.</strong>{c.roiIA !== null ? ` (ROI ${n(c.roiIA)}%)` : ""}</> : null}.</> : "ainda nenhum jogo conferido."}</p>
      <ModeloTemporada />
      <p className="mt-1 text-xs text-muted-foreground">📈 Conta que aprende nos jogos guardados aqui: {c.jogosAprendida ? <>erro médio <strong className="text-foreground">{n(c.erroTotalAprendida)}</strong> × conta normal {n(c.erroTotalNormalAprendida)} pontos em {c.jogosAprendida} jogos.</> : "ainda nenhum jogo conferido."}</p>
      {!c.jogos ? <p className="mt-2 text-muted-foreground">Ainda nenhum jogo conferido com as duas versões (o teste começou em 15/12/2026).</p> : <>
      <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm">
        <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3">Erro médio (pontos)</th><th className="pr-3 text-right">Conta normal</th><th className="pr-3 text-right">Com fase recente</th><th className="text-right">Jogos</th></tr></thead>
        <tbody>
          <tr className="border-t border-border text-foreground"><td className="py-1.5 pr-3 font-medium">Total do jogo</td><td className={`pr-3 text-right ${mt === "normal" ? "font-semibold text-primary" : ""}`}>{n(c.erroTotalNormal)}</td><td className={`pr-3 text-right ${mt === "recente" ? "font-semibold text-primary" : ""}`}>{n(c.erroTotalRecente)}</td><td className="text-right">{c.jogos}</td></tr>
          <tr className="border-t border-border text-foreground"><td className="py-1.5 pr-3 font-medium">Pontos de cada time</td><td className={`pr-3 text-right ${mp === "normal" ? "font-semibold text-primary" : ""}`}>{n(c.erroTimeNormal)}</td><td className={`pr-3 text-right ${mp === "recente" ? "font-semibold text-primary" : ""}`}>{n(c.erroTimeRecente)}</td><td className="text-right">{c.jogosTimes}</td></tr>
        </tbody>
      </table></div>
      <p className="mt-2 text-xs text-muted-foreground">A fase recente chegou mais perto do total em {c.recenteMaisPerto} de {c.jogos} jogos. Menor erro em verde. {c.jogos < 50 ? `Com ${c.jogos} jogos ainda pode ser sorte: o veredito fica confiável a partir de uns 50.` : "Já dá para confiar na diferença."}</p></>}
    </section>); })()}
    <ul className="space-y-2">{q.data.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-sm">
      <div className="min-w-0"><p className="font-semibold text-foreground">{p.jogo}</p>
        <p className="text-xs text-muted-foreground">{quando(p.hora)} · esperado {n(p.esperado)}{p.recente ? ` (fase recente ${n(p.recente.esperado)})` : ""}{p.completa ? ` (completa ${n(p.completa.esperado)})` : ""}{p.aprendida ? ` (aprende ${n(p.aprendida.esperado)})` : ""}{p.ia ? ` · 🤖 IA ${n(p.ia.total)}, ${p.ia.lado === "mais" ? "Mais" : "Menos"} de ${n(p.ia.linha)}${p.iaOk === true ? " ✓" : p.iaOk === false ? " ✗" : ""}` : ""}{p.total !== undefined ? ` · real ${p.total} (${p.total - p.esperado > 0 ? "+" : ""}${n(Math.round((p.total - p.esperado) * 10) / 10)})` : ""}{p.linha !== undefined ? ` · ${p.lado === "mais" ? "Mais" : "Menos"} de ${n(p.linha)}${p.chance !== undefined ? ` (${n(p.chance)}%)` : ""}` : ""}</p></div>
      <span className={p.ok === undefined ? "text-xs text-muted-foreground" : p.ok ? "font-semibold text-primary" : "font-semibold text-destructive"}>{p.devolucao ? "↔ Devolvida" : p.linha === undefined ? (p.total !== undefined ? "sem linha" : "Aguardando") : p.ok === undefined ? "Aguardando" : p.ok ? "✓" : "✗"}</span>
    </li>)}</ul>
  </div>;
}

/** Conta que aprende com as temporadas: com quantos jogos aprendeu, o erro em jogos que não viu e o peso de cada fator. */
function ModeloTemporada() {
  const q = useQuery({ queryKey: ["nba", "modelo-temporada"], queryFn: () => modeloTemporadaNBA(), staleTime: 30 * 60_000 });
  const m = q.data;
  if (!m) return null;
  const n = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");
  return <div className="mt-2 rounded-lg border border-dashed border-accent/60 p-2 text-xs text-muted-foreground">
    <p className="text-foreground">📈 Conta que aprende com as temporadas: treinada com <strong>{m.jogos}</strong> jogos (esta temporada e a anterior, com o que se sabia antes de cada jogo).</p>
    <p>Teste em {m.teste.jogos} jogos que ela não viu: erro médio <strong className={m.teste.erroModelo < m.teste.erroBase ? "text-primary" : "text-foreground"}>{n(m.teste.erroModelo)}</strong> pontos × {n(m.teste.erroBase)} só com as médias da temporada × {n(m.teste.erroRecente)} com a fase recente. Variação real ±{n(m.desvio)}.</p>
    <p>Peso de cada fator: {NOMES_FATORES.map((f, i) => `${f} ${n(m.pesos[i] ?? 0)}`).join(" · ")}.</p>
  </div>;
}
