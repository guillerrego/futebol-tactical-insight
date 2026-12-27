import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { PalitosFutebol, PalitosPontosNBA, RitmoNBA } from "@/components/GraficoPalitos";
import { SeloVelvet, useOddsVelvet, type OddAlternativa } from "@/components/OddVelvet";
import { enviadosTelegramDia, type EnviadosTelegramDia } from "@/lib/telegram-tela.functions";
import { linkEvento99 } from "@/lib/odds-99play";

export const Route = createFileRoute("/telegram")({
  head: () => ({ meta: [{ title: "Enviados no Telegram — Craque IA" }, { name: "description", content: "Os melhores palpites do dia, os mesmos mandados no Telegram, com gráficos e botões das casas." }] }),
  component: Pagina,
});

const hojeBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
// Alguns palpites (ex.: 8 mais favoráveis) saem sem odd guardada: mostra "—" em vez de quebrar a página (17/12/2026).
const odd = (n: number | null | undefined) => typeof n === "number" && Number.isFinite(n) && n > 0 ? n.toFixed(2).replace(".", ",") : "—";
const TURNO: Record<string, string> = { manha: "☀️ Manhã (11h)", noite: "🌙 Noite (19h50)", teste: "🧪 Teste" };
type Perna = EnviadosTelegramDia["enviados"][number]["palpite"]["pernas"][number];

function Selo({ r }: { r: Perna["resultado"] }) {
  if (!r) return <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">aguardando</span>;
  const cor = r === "ganhou" ? "bg-primary/20 text-primary" : r === "perdeu" ? "bg-destructive/20 text-destructive" : "bg-muted text-muted-foreground";
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${cor}`}>{r === "ganhou" ? "✓ bateu" : r === "perdeu" ? "✗ perdeu" : "anulada"}</span>;
}

function Pagina() {
  const { userId, carregando } = useContaApostas();
  const [data, setData] = useState(hojeBRT());
  const ler = useServerFn(enviadosTelegramDia);
  // Primeiro só os palpites (rápido); os gráficos chegam numa segunda leitura e completam a tela.
  const base = useQuery({ queryKey: ["telegram-dia", data, userId, "base"], queryFn: () => ler({ data: { data, graficos: false } }), enabled: !!userId, refetchInterval: 5 * 60_000, retry: 1 });
  const comGraf = useQuery({ queryKey: ["telegram-dia", data, userId, "graficos"], queryFn: () => ler({ data: { data } }), enabled: !!userId && !!base.data?.enviados.length, staleTime: 5 * 60_000, retry: 1 });
  const q = base;
  const r = comGraf.data ?? base.data;
  const abertas = (r?.enviados ?? []).flatMap((e) => e.palpite.pernas).filter((x) => x.resultado === null && Date.parse(x.hora) > Date.now());
  const velvet = useOddsVelvet(abertas);
  const turnos = [...new Set((r?.enviados ?? []).map((e) => e.turno))];
  const conferidos = (r?.enviados ?? []).filter((e) => e.palpite.resultado === "ganhou" || e.palpite.resultado === "perdeu");
  return <main className="mx-auto max-w-3xl px-4 py-6">
    <Link to="/" className="text-sm text-accent underline">← Voltar</Link>
    <h1 className="mt-2 font-display text-2xl uppercase">📲 Enviados no Telegram</h1>
    <p className="mt-1 text-sm text-muted-foreground">Os mesmos palpites que o robô mandou no Telegram: o melhor de cada lista do app (IA do dia, Certeiras, 8 mais favoráveis, Múltipla da esperança e IA da calculadora), sem repetir o mesmo mercado. Cada palpite traz o gráfico dos últimos jogos e os botões das casas.</p>
    <div className="my-4 flex items-center gap-2">
      <label className="text-xs text-muted-foreground">Data <Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} className="inline-block w-auto" /></label>
      {data !== hojeBRT() && <Button size="sm" variant="outline" onClick={() => setData(hojeBRT())}>Hoje</Button>}
    </div>
    {carregando ? <p className="text-sm text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="space-y-2"><p className="text-sm text-muted-foreground">Entre na sua conta para ver os palpites.</p><EntrarApostas /></div>
      : q.isLoading ? <p className="animate-pulse text-sm text-muted-foreground">Carregando os palpites e os gráficos…</p>
      : q.isError ? <div role="alert" className="space-y-2 text-sm text-destructive"><p>Não foi possível carregar agora.</p><p className="text-xs text-muted-foreground">{q.error instanceof Error ? q.error.message : String(q.error)}</p><Button size="sm" variant="outline" onClick={() => void q.refetch()}>Tentar de novo</Button></div>
      : !r?.enviados.length ? <p className="text-sm text-muted-foreground">Nenhum palpite foi enviado ao Telegram nesta data{data === hojeBRT() ? " ainda (os envios saem às 11h e às 19h50)" : ""}.</p>
      : <>
        {comGraf.isLoading && <p className="mb-2 animate-pulse text-xs text-muted-foreground">Carregando os gráficos…</p>}
        {conferidos.length > 0 && <p className="mb-3 text-sm text-muted-foreground">Nesta data: <strong className="text-foreground">{conferidos.filter((e) => e.palpite.resultado === "ganhou").length} de {conferidos.length}</strong> bateram.</p>}
        {turnos.map((t) => <section key={t} className="mb-6">
          <h2 className="mb-2 font-semibold text-foreground">{TURNO[t] ?? t}</h2>
          <div className="space-y-3">{r.enviados.filter((e) => e.turno === t).map((e, i) => <Cartao key={i} e={e} r={r} velvet={velvet} />)}</div>
        </section>)}
        <p className="text-xs text-muted-foreground">Odds da 99play de quando o palpite saiu: confira na casa antes de apostar. O selo "Velvet" mostra a odd de agora na Velvet Spin quando ela tem o mesmo mercado. Sem garantia de acerto.</p>
      </>}
  </main>;
}

function Cartao({ e, r, velvet }: { e: EnviadosTelegramDia["enviados"][number]; r: EnviadosTelegramDia; velvet: (i: { esporte: string; jogo: string; mercado: string }) => OddAlternativa | undefined }) {
  const p = e.palpite;
  return <article className={`rounded-xl border-2 p-4 ${p.resultado === "ganhou" ? "border-primary/70" : p.resultado === "perdeu" ? "border-destructive/60" : "border-border"} bg-card`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold text-foreground">{e.bloco}{p.pernas.length > 1 ? ` · múltipla de ${p.pernas.length}` : ""} · odd <span className="text-primary">{odd(p.odd)}</span></h3>
      <span className="flex items-center gap-2"><Prob prob={Math.round(p.chance ?? 0)} /><Selo r={p.resultado} /></span>
    </div>
    <ul className="mt-2 divide-y divide-border">{p.pernas.map((x) => <Linha key={`${x.esporte}-${x.fixture}-${x.mercado}`} x={x} r={r} multipla={p.pernas.length > 1} velvet={velvet} />)}</ul>
  </article>;
}

function Linha({ x, r, multipla, velvet }: { x: Perna; r: EnviadosTelegramDia; multipla: boolean; velvet: (i: { esporte: string; jogo: string; mercado: string }) => OddAlternativa | undefined }) {
  const aberta = x.resultado === null && Date.parse(x.hora) > Date.now();
  const f = x.esporte === "futebol" ? r.futebol[x.fixture] : undefined;
  const n = x.esporte === "nba" ? r.nba[String(x.fixture)] : undefined;
  const linhaNBA = Number((x.mercado ?? "").match(/de ([\d.]+) pontos/i)?.[1] ?? NaN);
  return <li className="py-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-foreground">{x.esporte === "nba" ? "🏀" : "⚽"} <strong>{x.mercado}</strong></span>
      <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">odd {odd(x.odd)} · {Math.round(x.chance ?? 0)}%{multipla && <Selo r={x.resultado} />}{aberta && typeof x.odd === "number" && x.odd > 0 && <SeloVelvet odd99={x.odd} velvet={velvet(x)} />}</span>
    </div>
    <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}</p>
    {f && <PalitosFutebol mercado={x.mercado} casa={f.casa} fora={f.fora} {...(f.ultimosCasa ? { ultimosCasa: f.ultimosCasa } : {})} {...(f.ultimosFora ? { ultimosFora: f.ultimosFora } : {})} {...(f.especiais ? { especiais: f.especiais } : {})} />}
    {n && Number.isFinite(linhaNBA) && <PalitosPontosNBA casa={n.casa} fora={n.fora} resultado={x.mercado} linha={linhaNBA} />}
    {n && <RitmoNBA casa={n.casa.nome} fora={n.fora.nome} />}
    {aberta && <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button asChild size="sm" className="h-8 gap-1.5 px-2.5 text-xs"><a href={x.evento99 ? linkEvento99(x.evento99) : "https://99play.io/sports"} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />99play</a></Button>
      <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 px-2.5 text-xs"><a href="https://velvetspin.fun/sports" target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Velvet Spin</a></Button>
      {velvet(x)?.url && <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 px-2.5 text-xs"><a href={velvet(x)!.url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />1win</a></Button>}
      <BotaoCupom sel={{ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance ?? 0) }} className="h-8" />
    </div>}
  </li>;
}
