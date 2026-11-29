import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { jogosNBA } from "@/lib/nba.functions";
import { mercadosNBA, totalPrevisto, chanceCasa, type JogoNBA } from "@/lib/nba";
import { Prob } from "@/components/Prob";
import { Input } from "@/components/ui/input";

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

const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

function PaginaNBA() {
  const [data, setData] = useState(hoje);
  const q = useQuery({ queryKey: ["nba", "ultimos15", data], queryFn: () => jogosNBA({ data: { data } }), refetchInterval: 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true });
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 text-center">
        <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</Link>
        <h1 className="mt-2 font-display text-4xl text-foreground">NBA</h1>
        <p className="mt-1 text-sm text-muted-foreground">Últimos 15 jogos · Desfalques · ESPN</p>
        <div className="mx-auto mt-4 w-48"><Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} /></div>
      </header>
      {q.isLoading && <p className="text-center text-muted-foreground">Carregando jogos…</p>}
      {q.isError && <p className="text-center text-destructive">Não foi possível carregar os jogos da NBA.</p>}
      {q.data?.length === 0 && <p className="text-center text-muted-foreground">Nenhum jogo da NBA nesta data.</p>}
      <div className="space-y-4">{q.data?.map((j) => <Cartao key={j.id} j={j} />)}</div>
    </main>
  );
}

function Lado({ t, chance }: { t: JogoNBA["casa"]; chance: number }) {
  const h = t.historico;
  return (
    <div className="flex flex-1 flex-col items-center gap-1 text-center">
      {t.logo && <img src={t.logo} alt="" className="h-12 w-12" loading="lazy" />}
      <span className="font-semibold text-foreground">{t.nome}</span>
      <span className="text-xs text-muted-foreground">{h?.geral.jogos ?? 0}/15 jogos · {t.campanha} V–D</span>
      {h && h.geral.jogos > 0 && <span className="text-xs text-muted-foreground">{h.geral.feitos.toFixed(1)} marcados · {h.geral.sofridos.toFixed(1)} sofridos</span>}
      {t.placar !== undefined ? <span className="text-2xl font-bold text-foreground">{t.placar}</span> : h && h.geral.jogos < 3 ? <span className="text-sm text-muted-foreground">Amostra insuficiente</span> : <Prob prob={Math.round(chance * 100)} className="text-lg" />}
    </div>
  );
}

function HistoricoTime({ t }: { t: JogoNBA["casa"] }) {
  const h = t.historico;
  if (!h) return null;
  return <details className="mt-3 border-t border-border pt-3">
    <summary className="cursor-pointer text-sm font-medium text-foreground">{t.nome} · Histórico e desfalques</summary>
    <div className="mt-3 space-y-3 text-xs">
      {!h.historicoDisponivel && <p className="text-destructive">Histórico indisponível na ESPN. Nova consulta na próxima atualização.</p>}
      {h.historicoDisponivel && h.geral.jogos < 15 && <p className="text-muted-foreground">{h.geral.jogos} dos 15 jogos disponíveis.</p>}
      <p className="text-muted-foreground">Mando desta partida: {h.local.jogos} jogos · {h.local.vitorias} V / {h.local.derrotas} D</p>
      <h3 className="font-semibold text-foreground">Desfalques</h3>
      {!h.lesoesDisponiveis ? <p className="text-muted-foreground">Boletim atual indisponível para esta partida.</p> : h.desfalques.length === 0 ? <p className="text-muted-foreground">Nenhum desfalque informado pela ESPN.</p> : <ul className="space-y-1">{h.desfalques.map((d) => <li key={`${d.id}-${d.nome}`} className="flex flex-wrap justify-between gap-2 text-foreground"><span>{d.nome}</span><span className={d.confirmado ? "text-destructive" : "text-muted-foreground"}>{d.status}{d.detalhe ? ` · ${d.detalhe}` : ""}</span></li>)}</ul>}
      {h.cruzamentoDisponivel ? <p className="text-muted-foreground">Cruzamento: {h.semDesfalques.jogos} jogos sem os desfalques confirmados · {h.semDesfalques.vitorias} V / {h.semDesfalques.derrotas} D · {h.semDesfalques.feitos.toFixed(1)} pontos marcados / {h.semDesfalques.sofridos.toFixed(1)} sofridos.</p> : h.desfalques.some((d) => d.confirmado) && <p className="text-muted-foreground">Amostra sem os desfalques insuficiente: {h.semDesfalques.jogos}/3 jogos. Sem ajuste nas probabilidades.</p>}
      {h.partidas.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left"><thead className="text-muted-foreground"><tr><th className="py-2 pr-2">Data</th><th className="pr-2">Adversário</th><th className="pr-2">Mando</th><th className="text-right">Placar</th></tr></thead><tbody>{h.partidas.map((p) => <tr key={p.id} className="border-t border-border text-foreground"><td className="whitespace-nowrap py-2 pr-2">{new Date(p.hora).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })}</td><td className="pr-2">{p.adversario}</td><td className="pr-2">{p.casa ? "Casa" : "Fora"}</td><td className="whitespace-nowrap text-right">{p.feitos}–{p.sofridos} {p.feitos > p.sofridos ? "V" : "D"}</td></tr>)}</tbody></table></div>}
    </div>
  </details>;
}

function Cartao({ j }: { j: JogoNBA }) {
  const pc = chanceCasa(j);
  const mercados = mercadosNBA(j).filter((m) => m.prob >= 75).sort((a, b) => b.prob - a.prob);
  const hora = new Date(j.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <p className="mb-3 text-center text-xs text-muted-foreground">{j.encerrado ? "Encerrado" : j.fora.placar !== undefined ? j.status : hora}</p>
      <div className="flex items-start gap-3">
        <Lado t={j.fora} chance={1 - pc} />
        <span className="pt-4 text-sm text-muted-foreground">@</span>
        <Lado t={j.casa} chance={pc} />
      </div>
      {j.casa.mediaPontos > 0 && <p className="mt-3 text-center text-xs text-muted-foreground">Total previsto: {Math.round(totalPrevisto(j))} pontos</p>}
      {mercados.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
          {mercados.map((m) => <li key={m.nome} className="flex justify-between text-foreground"><span>{m.nome}</span><Prob prob={m.prob} /></li>)}
        </ul>
      )}
      <HistoricoTime t={j.fora} />
      <HistoricoTime t={j.casa} />
    </article>
  );
}
