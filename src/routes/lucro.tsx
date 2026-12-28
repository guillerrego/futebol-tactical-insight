import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BotaoCupom } from "@/components/BotaoCupom";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { lucroHoje, type PalpiteLucro, type SecaoLucro } from "@/lib/lucro-hoje.functions";
import { linkEvento99 } from "@/lib/odds-99play";
import { TresCasas, useOddsVelvet, type OddAlternativa } from "@/components/OddVelvet";

/** Aba "💰 Só o que dá lucro" (27/12/2026): palpites de hoje só das seções com lucro no /desempenho. */
export const Route = createFileRoute("/lucro")({
  head: () => ({ meta: [{ title: "Só o que dá lucro — Craque IA" }, { name: "description", content: "Os palpites de hoje só das seções do app que estão dando lucro." }] }),
  component: Pagina,
});

const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n?: number) => (n && n > 1 ? n.toFixed(2).replace(".", ",") : "—");
const num = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

function Palpite({ p, alt }: { p: PalpiteLucro; alt: (i: { esporte: string; jogo: string; mercado: string }) => OddAlternativa | undefined }) {
  const multipla = p.pernas.length > 1;
  return <li className="py-3 text-sm">
    {multipla && <p className="mb-1 text-xs font-semibold text-foreground">Múltipla · odd {odd(p.odd)} · {num(p.chance)}% de bater tudo</p>}
    <ul className={multipla ? "space-y-2 border-l-2 border-primary/40 pl-3" : ""}>
      {p.pernas.map((x, i) => <li key={i}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-foreground">{x.esporte === "nba" ? "🏀" : "⚽"} <strong>{x.mercado}</strong></span>
          <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"><TresCasas odd99={x.odd} velvet={alt(x)} />{!alt(x) && <>odd {odd(x.odd)}</>} · {num(x.chance)}%</span>
        </div>
        <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="h-7 gap-1.5 px-2 text-xs"><a href={x.evento99 ? linkEvento99(x.evento99) : "https://99play.io/sports"} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />99play</a></Button>
          <Button asChild size="sm" variant="outline" className="h-7 gap-1.5 px-2 text-xs"><a href="https://velvetspin.fun/sports" target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Velvet Spin</a></Button>
          {alt(x)?.url && <Button asChild size="sm" variant="outline" className="h-7 gap-1.5 px-2 text-xs"><a href={alt(x)!.url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />1win</a></Button>}
          {x.fixture && <BotaoCupom sel={{ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }} className="h-7" />}
        </div>
      </li>)}
    </ul>
  </li>;
}

function Secao({ s, alt }: { s: SecaoLucro; alt: (i: { esporte: string; jogo: string; mercado: string }) => OddAlternativa | undefined }) {
  const acerto = s.resolvidos ? Math.round((s.acertos / s.resolvidos) * 100) : 0;
  return <section className="rounded-xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold text-foreground">{s.secao}{s.esporte !== "ambos" && <span className="ml-1 text-xs font-normal text-muted-foreground">({s.esporte === "nba" ? "NBA" : "futebol"})</span>}</h2>
      <span className={`rounded px-2 py-0.5 text-xs font-semibold ${s.nivel === "comprovada" ? "bg-primary/15 text-primary" : "bg-amber-500/15 text-amber-500"}`}>{s.nivel === "comprovada" ? "✅ Lucro comprovado" : "⏳ Promissora"}</span>
    </div>
    <p className="text-xs text-muted-foreground">Retorno <strong className="text-primary">+{num(s.roi)}%</strong> · acertou {s.acertos} de {s.resolvidos} ({acerto}%)</p>
    {s.palpites.length ? <ul className="divide-y divide-border">{s.palpites.map((p, i) => <Palpite key={i} p={p} alt={alt} />)}</ul>
      : <p className="mt-2 text-sm text-muted-foreground">Nenhum palpite dessa seção para hoje que ainda não começou.</p>}
  </section>;
}

function Conteudo() {
  const ler = useServerFn(lucroHoje);
  const q = useQuery({ queryKey: ["lucro-hoje"], queryFn: () => ler(), refetchInterval: 5 * 60_000, retry: 1 });
  const alt = useOddsVelvet((q.data?.secoes ?? []).flatMap((s) => s.palpites.flatMap((p) => p.pernas)));
  if (q.isLoading) return <p className="text-center text-muted-foreground animate-pulse">Juntando os palpites que dão lucro…</p>;
  if (q.isError || !q.data) return <div role="alert" className="text-center text-destructive">Não foi possível carregar agora. <Button size="sm" variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button></div>;
  const { secoes, aviso } = q.data;
  if (aviso) return <p className="text-center text-muted-foreground">{aviso}</p>;
  const comprovadas = secoes.filter((s) => s.nivel === "comprovada"), promissoras = secoes.filter((s) => s.nivel === "promissora");
  const total = secoes.reduce((n, s) => n + s.palpites.length, 0);
  return <div className="space-y-6">
    <p className="text-center text-sm text-muted-foreground">{total ? `${total} palpite${total > 1 ? "s" : ""} hoje` : "Nenhum palpite para agora"} de {secoes.length} seções com lucro.</p>
    {comprovadas.length > 0 && <div className="space-y-3"><h2 className="font-display text-2xl text-foreground">✅ Lucro comprovado</h2>
      <p className="text-xs text-muted-foreground">30 ou mais palpites conferidos com retorno positivo.</p>{comprovadas.map((s) => <Secao key={s.secao + s.esporte} s={s} alt={alt} />)}</div>}
    {promissoras.length > 0 && <div className="space-y-3"><h2 className="font-display text-2xl text-foreground">⏳ Promissoras</h2>
      <p className="text-xs text-muted-foreground">Retorno positivo, mas ainda com poucos palpites conferidos (10 a 29). Pode ser sorte: aposte valores menores.</p>{promissoras.map((s) => <Secao key={s.secao + s.esporte} s={s} alt={alt} />)}</div>}
    {!secoes.length && <p className="text-center text-muted-foreground">Nenhuma seção está dando lucro no momento.</p>}
  </div>;
}

function Pagina() {
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Voltar</Link>
    <header className="text-center">
      <h1 className="font-display text-4xl text-foreground">💰 Só o que dá lucro</h1>
      <p className="mt-2 text-sm text-muted-foreground">Os palpites de hoje que ainda não começaram, só das seções que estão dando lucro em <Link to="/desempenho" className="underline">📊 O que está dando lucro</Link>. A lista muda sozinha quando uma seção passa a ganhar ou a perder.</p>
    </header>
    {carregando ? null : userId ? <Conteudo /> : <EntrarApostas />}
  </main>;
}
