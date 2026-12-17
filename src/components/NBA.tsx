import { temValor } from "@/lib/ev-minimo";
import { Link } from "@tanstack/react-router";
import { PalitosPontosNBA, RitmoNBA } from "@/components/GraficoPalitos";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { registrarPalpitesNBA } from "@/lib/nba-palpites.functions";
import { jogosNBA } from "@/lib/nba.functions";
import { mercadosNBA, totalPrevisto, chanceCasa, type JogoNBA } from "@/lib/nba";
import { Prob } from "@/components/Prob";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { buscarTotaisNBA99 } from "@/lib/odds-99play-nba.functions";
import { oportunidadesPontosTimeNBA, oportunidadesTotalNBA } from "@/lib/odds-99play-nba";
import { linkEvento99 } from "@/lib/odds-99play";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { VariacoesNBA } from "@/components/VariacoesNBA";
import { JogadoresNBA } from "@/components/JogadoresNBA";
import { MultiplaNBA } from "@/components/MultiplaNBA";
import { MultiplaOdd50NBA } from "@/components/MultiplaOdd50NBA";
import { DoisJogosNBA } from "@/components/DoisJogosNBA";
import { NotasNBA } from "@/components/NotasNBA";
import { PontuacaoNBA } from "@/components/PontuacaoNBA";
import { DestaquesNBA } from "@/components/DestaquesNBA";
import { AoVivoNBA } from "@/components/AoVivoNBA";
import { CombinadaNBA } from "@/components/CombinadaNBA";
import { BotaoCupom } from "@/components/BotaoCupom";
import { SeloValorNBA } from "@/components/SeloValorNBA";
import { valorNBA } from "@/lib/nba-valor";
import { useCalibracao } from "@/lib/use-calibracao";

const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

/** Página da NBA. `inicio`: dentro da tela inicial (sem o link "Craque IA" e sem o título grande). */
export function ConteudoNBA({ inicio = false }: { inicio?: boolean }) {
  const [data, setData] = useState(hoje);
  const [secao, setSecao] = useState<"jogos" | "jogadores" | "pontuacao">("jogos");
  const q = useQuery({ queryKey: ["nba", "ultimos15", data], queryFn: () => jogosNBA({ data: { data } }), refetchInterval: 60_000, refetchOnWindowFocus: true, refetchOnReconnect: true });
  return (
    <>
      <header className="mb-6 text-center">
        {!inicio && <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</Link>}
        {!inicio && <h1 className="mt-2 font-display text-4xl text-foreground">NBA</h1>}
        <p className="mt-1 text-sm text-muted-foreground">Últimos 15 jogos · Desfalques · ESPN</p>
        <Link to="/nba-acertos" className="mt-2 inline-block text-sm text-accent underline">Histórico dos palpites →</Link>
        <div className="mx-auto mt-4 w-48"><Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} /></div>
      </header>
      <div role="tablist" aria-label="Seções da NBA" className="mx-auto mb-6 grid max-w-sm grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1">
        {([["jogos", "Jogos e pontos"], ["jogadores", "Jogadores"], ["pontuacao", "Pontuação"]] as const).map(([valor, nome]) => (
          <button key={valor} type="button" role="tab" aria-selected={secao === valor} onClick={() => setSecao(valor)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${secao === valor ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{nome}</button>
        ))}
      </div>
      {q.isLoading && <p className="text-center text-muted-foreground">Carregando jogos…</p>}
      {q.isError && <p className="text-center text-destructive">Não foi possível carregar os jogos da NBA.</p>}
      {q.data?.length === 0 && <p className="text-center text-muted-foreground">Nenhum jogo da NBA nesta data.</p>}
      {secao === "pontuacao" ? <PontuacaoNBA data={data} /> : secao === "jogos" ? <section role="tabpanel" aria-label="Jogos e pontos">
        {q.data && q.data.length > 0 && <CombinadaNBA jogos={q.data} data={data} />}
        <TotaisNBA jogos={q.data ?? []} data={data} />
        <div className="space-y-4">{q.data?.map((j) => <Cartao key={j.id} j={j} />)}</div>
      </section> : <section role="tabpanel" aria-label="Jogadores">
        {q.data && q.data.length > 0 && <DoisJogosNBA jogos={q.data} data={data} />}
        {q.data && q.data.length > 0 && <NotasNBA jogos={q.data} data={data} />}
        {q.data && q.data.length > 0 && <DestaquesNBA jogos={q.data} />}
        {q.data && q.data.length > 0 && <MultiplaNBA jogos={q.data} data={data} />}
        {q.data && q.data.length > 0 && <MultiplaOdd50NBA jogos={q.data} data={data} />}
        <JogadoresDoDia jogos={q.data ?? []} />
      </section>}
    </>
  );
}

function TotaisNBA({ jogos, data }: { jogos: JogoNBA[]; data: string }) {
  const { userId, carregando } = useContaApostas();
  const ler = useServerFn(buscarTotaisNBA99);
  const t = useQuery({ queryKey: ["nba", "totais-99play", userId], queryFn: () => ler(), enabled: !!userId, refetchInterval: 5 * 60_000, refetchOnWindowFocus: true });
  const lista = t.data && "totais" in t.data ? oportunidadesTotalNBA(jogos, t.data.totais) : [];
  const porTime = t.data && "totais" in t.data ? oportunidadesPontosTimeNBA(jogos, t.data.totais) : [];
  // Na tela só as linhas EV+ (pedido do usuário); o histórico continua guardando todas as de 70%+.
  const cal = useCalibracao();
  const ev = <T extends { prob: number; odd: number }>(xs: T[]) => xs.filter((o) => temValor(valorNBA(cal.corrigir("nbaTotais", o.prob), o.odd).ev));
  const listaEV = ev(lista), porTimeEV = ev(porTime);
  const gravar = useServerFn(registrarPalpitesNBA);
  const assinatura = lista.map((o) => `${o.id}:${o.resultado}`).join("|");
  useEffect(() => {
    if (!userId || !lista.length) return;
    const hora = new Map(jogos.map((j) => [j.id, j.hora]));
    void gravar({ data: { palpites: lista.map((o) => ({ ...o, data, hora: hora.get(o.id) ?? "" })) } }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinatura, userId]);
  return (
    <>
    <section className="mb-6 rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold text-foreground">Total de pontos · 99play</h2>
      <p className="text-xs text-muted-foreground">Linha principal da 99play comparada com os últimos 15 jogos e desfalques · só chances de 70% ou mais e <strong className="text-foreground">só EV+</strong>: a chance do app (misturada com a da casa, para não confiar cegamente no modelo) vezes a odd passa de 1 — é a aposta que paga mais do que vale.</p>
      {carregando ? <p className="mt-2 text-sm text-muted-foreground">Conferindo sua conta…</p>
        : !userId ? <div className="mt-3 space-y-2"><p className="text-sm text-muted-foreground">Entre na sua conta para ver as linhas da 99play.</p><EntrarApostas /></div>
        : t.isLoading ? <p className="mt-2 text-sm text-muted-foreground">Lendo a 99play…</p>
        : t.isError || (t.data && "erro" in t.data) ? <p className="mt-2 text-sm text-destructive">Não foi possível ler a 99play agora.</p>
        : listaEV.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhuma linha EV+ nesta data{lista.length ? ` (${lista.length} com 70% ou mais, mas a odd paga menos do que a chance vale)` : ""}.</p>
        : <ul className="mt-3 divide-y divide-border">{listaEV.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0"><p className="text-foreground">{o.jogo}</p><p className="text-muted-foreground">{o.resultado} · odd {o.odd.toFixed(2)}</p>{(() => { const j = jogos.find((x) => x.id === String(o.id).split(":")[0]); return j ? <><PalitosPontosNBA casa={j.casa} fora={j.fora} resultado={o.resultado} linha={o.linha} /><RitmoNBA casa={j.casa.nome} fora={j.fora.nome} /></> : null; })()}</div>
            <div className="flex flex-wrap items-center gap-2"><Prob prob={o.prob} /><SeloValorNBA prob={o.prob} odd={o.odd} /><BotaoCupom sel={{ fixture_id: Number(String(o.id).split(":")[0]), jogo: o.jogo, mercado: o.resultado, probabilidade: o.prob }} /><Button asChild size="sm" variant="outline"><a href={linkEvento99(o.eventoId)} target="_blank" rel="noreferrer" aria-label={`Abrir ${o.resultado} de ${o.jogo} na 99play`}><ExternalLink className="h-4 w-4" />Abrir na 99play</a></Button></div>
          </li>)}</ul>}
      {userId && t.data && "totais" in t.data && <div className="mt-4 border-t border-border pt-3">
        <h3 className="font-semibold text-foreground">Pontos de cada time · 99play</h3>
        <p className="text-xs text-muted-foreground">Linha principal de pontos de cada equipe comparada com o que ela marca e o adversário sofre · só chances de 70% ou mais e só EV+</p>
        {porTimeEV.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhuma linha de time EV+ nesta data{porTime.length ? ` (${porTime.length} com 70% ou mais, sem valor na odd)` : ""}.</p>
          : <ul className="mt-3 divide-y divide-border">{porTimeEV.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0"><p className="text-foreground">{o.jogo}</p><p className="text-muted-foreground">{o.resultado} · odd {o.odd.toFixed(2)}</p>{(() => { const j = jogos.find((x) => x.id === String(o.id).split(":")[0]); return j ? <><PalitosPontosNBA casa={j.casa} fora={j.fora} resultado={o.resultado} linha={o.linha} /><RitmoNBA casa={j.casa.nome} fora={j.fora.nome} /></> : null; })()}</div>
            <div className="flex flex-wrap items-center gap-2"><Prob prob={o.prob} /><SeloValorNBA prob={o.prob} odd={o.odd} /><BotaoCupom sel={{ fixture_id: Number(String(o.id).split(":")[0]), jogo: o.jogo, mercado: o.resultado, probabilidade: o.prob }} /><Button asChild size="sm" variant="outline"><a href={linkEvento99(o.eventoId)} target="_blank" rel="noreferrer" aria-label={`Abrir ${o.resultado} de ${o.jogo} na 99play`}><ExternalLink className="h-4 w-4" />Abrir na 99play</a></Button></div>
          </li>)}</ul>}
      </div>}
    </section>
    {userId && t.data && "totais" in t.data && <VariacoesNBA jogos={jogos} totais={t.data.totais} />}
    </>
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
          {mercados.map((m) => <li key={m.nome} className="flex items-center justify-between gap-2 text-foreground"><span>{m.nome}</span><span className="flex items-center gap-2"><Prob prob={m.prob} /><BotaoCupom sel={{ fixture_id: Number(j.id), jogo: `${j.fora.nome} @ ${j.casa.nome}`, mercado: m.nome, probabilidade: m.prob }} /></span></li>)}
        </ul>
      )}
      <AoVivoNBA j={j} />
      {j.confrontos && j.confrontos.length > 0 && (() => { const cs = j.confrontos; const v = cs.filter((x) => x.casaPts > x.foraPts).length;
        return <p className="mt-3 text-xs text-muted-foreground">Confrontos diretos ({cs.length}, últimas 2 temporadas): {j.casa.nome} {v} × {cs.length - v} · média de {Math.round(cs.reduce((s, x) => s + x.casaPts + x.foraPts, 0) / cs.length)} pontos no total ({Math.round(cs.reduce((s, x) => s + x.casaPts, 0) / cs.length)} × {Math.round(cs.reduce((s, x) => s + x.foraPts, 0) / cs.length)}) · último {cs[0]!.casaPts} × {cs[0]!.foraPts}</p>; })()}
      <HistoricoTime t={j.fora} />
      <HistoricoTime t={j.casa} />
    </article>
  );
}

/** Aba Jogadores: os mercados de jogadores de cada jogo que ainda não começou, um bloco por jogo. */
function JogadoresDoDia({ jogos }: { jogos: JogoNBA[] }) {
  const abertos = jogos.filter((j) => !j.encerrado && j.casa.placar === undefined).sort((a, b) => a.hora.localeCompare(b.hora));
  if (!jogos.length) return null;
  if (!abertos.length) return <p className="text-center text-muted-foreground">Nenhum jogo desta data ainda por começar.</p>;
  return <div className="space-y-4">{abertos.map((j) => (
    <article key={j.id} className="rounded-2xl border border-border bg-card p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-lg uppercase text-foreground">{j.fora.nome} @ {j.casa.nome}</h3>
        <span className="text-xs text-muted-foreground">{new Date(j.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
      </header>
      <JogadoresNBA j={j} />
    </article>
  ))}</div>;
}
