import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { aoVivoNBA } from "@/lib/nba.functions";
import { pontosPrevistos, type JogoNBA } from "@/lib/nba";
import { chanceMaisAoVivo, melhoresLinhasAoVivo, projecaoAoVivoNBA } from "@/lib/nba-intervalo";
import { oddMinimaNBA } from "@/lib/nba-valor";

const d1 = (n: number) => n.toFixed(1).replace(".", ",");
const numero = (v: string) => Number(v.replace(",", "."));

/** Análise ao vivo / intervalo de um jogo em andamento: ritmo, aproveitamento, projeção e melhores linhas. */
export function AoVivoNBA({ j }: { j: JogoNBA }) {
  const [aberto, setAberto] = useState(false);
  const [linhas, setLinhas] = useState({ total: "", casa: "", fora: "" });
  const q = useQuery({ queryKey: ["nba", "ao-vivo", j.id], queryFn: () => aoVivoNBA({ data: { eventoId: j.id } }), enabled: aberto, refetchInterval: 30_000 });
  if (j.encerrado || j.casa.placar === undefined) return null;
  if (!aberto) return <div className="mt-3 border-t border-border pt-3 text-center"><Button size="sm" variant="outline" onClick={() => setAberto(true)}>Análise ao vivo / intervalo</Button></div>;
  const r = q.data;
  const ao = r && !("erro" in r) ? r : null;
  const p = ao ? projecaoAoVivoNBA(ao, { casa: pontosPrevistos(j, "casa"), fora: pontosPrevistos(j, "fora") }) : null;
  const jogo = `${j.fora.nome} @ ${j.casa.nome}`;
  const melhores = p ? melhoresLinhasAoVivo(p) : [];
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
        <h4 className="mt-3 text-xs font-semibold text-foreground">Melhores linhas (75% ou mais)</h4>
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
        <p className="mt-2 text-[11px] text-muted-foreground">Projeção: metade pelo ritmo e aproveitamento de agora (puxados para a média da liga, porque meio jogo engana) e metade pela previsão de antes do jogo. A ESPN chega com atraso e a casa vê antes: aposte só se a odd for maior que a "odd ≥" e com valor menor que no pré-jogo. Atualiza a cada 30 s.</p>
      </>}
  </section>;
}
