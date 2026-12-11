import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { aoVivoNBA } from "@/lib/nba.functions";
import { pontosPrevistos, type JogoNBA } from "@/lib/nba";
import { chanceMaisAoVivo, melhoresLinhasAoVivo, oportunidadesAoVivoNBA, projecaoAoVivoNBA, type JogoAoVivoNBA } from "@/lib/nba-intervalo";
import { useServerFn } from "@tanstack/react-start";
import { buscarTotaisNBA99, linhasAoVivoNBA99 } from "@/lib/odds-99play-nba.functions";
import { linkEvento99, mesmoTime } from "@/lib/odds-99play";
import { useContaApostas } from "@/components/ContaApostas";
import { oddMinimaNBA } from "@/lib/nba-valor";

const d1 = (n: number) => n.toFixed(1).replace(".", ",");
const numero = (v: string) => Number(v.replace(",", "."));
const sucessoAoVivo = (r: unknown): r is JogoAoVivoNBA => typeof r === "object" && r !== null && "casa" in r && "fora" in r && "minutos" in r && "periodo" in r;

/** Análise ao vivo / intervalo de um jogo em andamento: ritmo, aproveitamento, projeção e melhores linhas. */
export function AoVivoNBA({ j }: { j: JogoNBA }) {
  // No intervalo a análise abre sozinha.
  const noIntervalo = /half/i.test(j.status);
  const [aberto, setAberto] = useState(noIntervalo);
  useEffect(() => { if (noIntervalo) setAberto(true); }, [noIntervalo]);
  const [linhas, setLinhas] = useState({ total: "", casa: "", fora: "" });
  const q = useQuery({ queryKey: ["nba", "ao-vivo", j.id], queryFn: () => aoVivoNBA({ data: { eventoId: j.id } }), enabled: aberto, refetchInterval: 5_000 });
  // O id do jogo na 99play vem da lista de antes do jogo (mesma consulta da seção de totais).
  const { userId } = useContaApostas();
  const lerTotais = useServerFn(buscarTotaisNBA99), lerAoVivo99 = useServerFn(linhasAoVivoNBA99);
  const tot = useQuery({ queryKey: ["nba", "totais-99play", userId], queryFn: () => lerTotais(), enabled: aberto && !!userId, refetchOnWindowFocus: false });
  const evento99 = tot.data && "totais" in tot.data ? tot.data.totais.find((o) => (mesmoTime(o.casa, j.casa.nome) && mesmoTime(o.fora, j.fora.nome)) || (mesmoTime(o.casa, j.fora.nome) && mesmoTime(o.fora, j.casa.nome)))?.eventoId : undefined;
  const q99 = useQuery({ queryKey: ["nba", "ao-vivo-99", evento99], queryFn: () => lerAoVivo99({ data: { eventoId: evento99! } }), enabled: aberto && !!userId && !!evento99, refetchInterval: 5_000 });
  if (j.encerrado || j.casa.placar === undefined) return null;
  if (!aberto) return <div className="mt-3 border-t border-border pt-3 text-center"><Button size="sm" variant="outline" onClick={() => setAberto(true)}>Análise ao vivo / intervalo</Button></div>;
  const r = q.data;
  const ao = sucessoAoVivo(r) ? r : null;
  const p = ao ? projecaoAoVivoNBA(ao, { casa: pontosPrevistos(j, "casa"), fora: pontosPrevistos(j, "fora") }) : null;
  const jogo = `${j.fora.nome} @ ${j.casa.nome}`;
  const melhores = p ? melhoresLinhasAoVivo(p) : [];
  // Palpite principal: a linha da 99play com valor e maior chance (75%+); sem ela, a linha da projeção com 80%+ de maior chance.
  const ops99 = p && q99.data && "total" in q99.data ? oportunidadesAoVivoNBA(p, q99.data.total) : [];
  const da99 = ops99.filter((o) => o.prob >= 75).sort((a, b) => b.prob - a.prob)[0];
  const daProj = p ? melhoresLinhasAoVivo(p, 80).sort((a, b) => b.prob - a.prob)[0] : undefined;
  const palpite = da99 ? { ...da99, fonte: "99play" as const } : daProj ? { ...daProj, odd: undefined, ev: undefined, fonte: "projeção" as const } : null;
  const calc = (nome: string, valor: string, final: number, desvio: number) => {
    const l = numero(valor);
    if (!(l > 0) || !p) return null;
    const pm = chanceMaisAoVivo(final, desvio, l);
    return <p className="text-xs text-foreground">{nome} {l}: mais <Prob prob={Math.round(pm)} /> (odd ≥ {oddMinimaNBA(pm).toFixed(2).replace(".", ",")}) · menos <Prob prob={Math.round(100 - pm)} /> (odd ≥ {oddMinimaNBA(100 - pm).toFixed(2).replace(".", ",")})</p>;
  };
  return <section className="mt-3 border-t border-border pt-3" aria-label="Análise ao vivo">
    <h3 className="text-sm font-semibold text-foreground">Análise ao vivo{ao?.intervalo ? " · INTERVALO" : ao ? ` · ${ao.descricao}` : ""}</h3>
    {q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Lendo o jogo na ESPN…</p>
      : !ao ? <p className="mt-2 text-sm text-destructive">{r && "erro" in r ? r.erro : "Não foi possível ler o jogo agora."}</p>
      : !p ? <p className="mt-2 text-sm text-muted-foreground">{ao.estado !== "in" ? "O jogo não está em andamento." : ao.periodo > 4 ? "Prorrogação: sem projeção." : "A projeção começa depois do 1º quarto (precisa de 12 minutos de jogo)."}</p>
      : <>
        <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
          {[p.fora, p.casa].map((t) => <div key={t.nome} className="rounded-lg border border-border p-2">
            <p className="font-semibold text-foreground">{t.nome}: {t.atual} agora → ~{Math.round(t.final)} no fim</p>
            <p className="text-muted-foreground">{t.pontosPorPosse !== null ? `${d1(t.pontosPorPosse)} pontos por posse · ` : ""}{t.arremessos !== null ? `${d1(t.arremessos)}% nos arremessos · ` : ""}{t.tres !== null ? `${d1(t.tres)}% de 3` : ""}</p>
          </div>)}
        </div>
        <p className="mt-2 text-sm text-foreground">Total: {p.total.atual} agora → <strong>~{Math.round(p.total.final)}</strong> no fim <span className="text-xs text-muted-foreground">(margem de erro ±{Math.round(p.total.desvio)} · faltam {Math.round(p.restante)} min)</span></p>
        {p.intensidade && <p className="text-xs text-muted-foreground">Intensidade: <strong className={p.intensidade === "alta" ? "text-primary" : p.intensidade === "baixa" ? "text-amber-200" : "text-foreground"}>{p.intensidade}</strong></p>}
        {p.motivos.length > 0 && <p className="mt-1 flex flex-wrap gap-1">{p.motivos.map((m) => <span key={m} className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-foreground">{m}</span>)}</p>}
        <div className="mt-3 rounded-xl border-2 border-primary bg-primary/15 p-3" aria-label="Palpite principal">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">{ao.intervalo ? "Palpite do intervalo" : "Palpite de agora"}</p>
          {!palpite ? <p className="mt-1 text-sm text-muted-foreground">Nenhuma linha com chance alta o bastante agora. Melhor não apostar neste momento.</p>
            : <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <div><p className="text-base font-bold text-foreground">{palpite.mercado}</p>
                <p className="text-xs text-muted-foreground">{palpite.fonte === "99play" ? <>99play paga <strong className="text-foreground">{palpite.odd?.toFixed(2).replace(".", ",")}</strong> · EV +{palpite.ev}%</> : <>Aposte só com odd ≥ <strong className="text-foreground">{oddMinimaNBA(palpite.prob).toFixed(2).replace(".", ",")}</strong> (a 99play não mostrou essa linha com valor)</>}</p></div>
              <span className="flex items-center gap-2"><Prob prob={Math.round(palpite.prob)} className="text-lg" /><BotaoCupom sel={{ fixture_id: Number(j.id), jogo, mercado: palpite.mercado, probabilidade: Math.round(palpite.prob) }} /></span>
            </div>}
        </div>
        <div className="mt-3 rounded-lg border-2 border-primary/60 bg-primary/5 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-xs font-semibold text-foreground">99play ao vivo × projeção · só EV+</h4>{evento99 && <a href={linkEvento99(evento99)} target="_blank" rel="noreferrer" className="text-xs text-accent underline">Abrir na 99play</a>}</div>
          {!userId ? <p className="text-xs text-muted-foreground">Entre na sua conta para cruzar com as linhas da 99play.</p>
            : tot.isLoading ? <p className="text-xs text-muted-foreground">Procurando o jogo na 99play…</p>
            : !evento99 ? <p className="text-xs text-muted-foreground">Jogo não encontrado na lista da 99play. Use a calculadora abaixo com a linha da casa.</p>
            : q99.isLoading ? <p className="text-xs text-muted-foreground">Lendo as linhas ao vivo…</p>
            : !q99.data || "erro" in q99.data ? <p className="text-xs text-muted-foreground">{q99.data && "erro" in q99.data ? q99.data.erro : "Não foi possível ler a 99play agora."} Use a calculadora abaixo.</p>
            : (() => { const ops = ops99; return ops.length === 0
              ? <p className="text-xs text-muted-foreground">Nenhuma linha da 99play com 70% ou mais e valor agora. Melhor esperar.</p>
              : <ul className="divide-y divide-border">{ops.slice(0, 6).map((o) => <li key={o.mercado} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
                <span className="text-foreground">{o.mercado} · odd {o.odd.toFixed(2).replace(".", ",")}</span>
                <span className="flex items-center gap-2"><Prob prob={Math.round(o.prob)} /><span className="rounded bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary" title={`Chance misturada com a da casa: ${o.chanceAjustada}%`}>EV+ {o.ev}%</span><BotaoCupom sel={{ fixture_id: Number(j.id), jogo, mercado: o.mercado, probabilidade: Math.round(o.prob) }} /></span>
              </li>)}</ul>; })()}
          {q99.data && "lidoEm" in q99.data && <p className="mt-1 text-[11px] text-muted-foreground">Odds lidas às {new Date(q99.data.lidoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "America/Sao_Paulo" })} · confira na casa antes de apostar: ao vivo a odd muda em segundos.</p>}
        </div>
        <h4 className="mt-3 text-xs font-semibold text-foreground">Melhores linhas pela projeção (75% ou mais)</h4>
        {melhores.length === 0 ? <p className="text-xs text-muted-foreground">Nenhuma linha com 75% ou mais agora.</p>
          : <ul className="divide-y divide-border">{melhores.map((m) => <li key={m.mercado} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
            <span className="text-foreground">{m.mercado}</span>
            <span className="flex items-center gap-2"><Prob prob={Math.round(m.prob)} /><span className="text-[11px] text-muted-foreground">odd ≥ {oddMinimaNBA(m.prob).toFixed(2).replace(".", ",")}</span><BotaoCupom sel={{ fixture_id: Number(j.id), jogo, mercado: m.mercado, probabilidade: Math.round(m.prob) }} /></span>
          </li>)}</ul>}
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-accent">Calcular a linha que a casa está oferecendo</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <label className="text-xs text-muted-foreground">Total do jogo<Input inputMode="decimal" value={linhas.total} onChange={(e) => setLinhas({ ...linhas, total: e.target.value })} placeholder="224,5" /></label>
            <label className="text-xs text-muted-foreground">{p.casa.nome}<Input inputMode="decimal" value={linhas.casa} onChange={(e) => setLinhas({ ...linhas, casa: e.target.value })} placeholder="112,5" /></label>
            <label className="text-xs text-muted-foreground">{p.fora.nome}<Input inputMode="decimal" value={linhas.fora} onChange={(e) => setLinhas({ ...linhas, fora: e.target.value })} placeholder="110,5" /></label>
          </div>
          <div className="mt-2 space-y-1">
            {calc("Total", linhas.total, p.total.final, p.total.desvio)}
            {calc(p.casa.nome, linhas.casa, p.casa.final, p.casa.desvio)}
            {calc(p.fora.nome, linhas.fora, p.fora.final, p.fora.desvio)}
          </div>
        </details>
        <p className="mt-2 text-[11px] text-muted-foreground">Projeção: metade pelo ritmo e aproveitamento de agora (puxados para a média da liga, porque meio jogo engana) e metade pela previsão de antes do jogo. A ESPN chega com atraso e a casa vê antes: aposte só se a odd for maior que a "odd ≥" e com valor menor que no pré-jogo. Atualiza a cada 5 s (com a aba aberta).</p>
      </>}
  </section>;
}
