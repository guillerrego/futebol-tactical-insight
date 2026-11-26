import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BrainCircuit, ArrowDown, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { analisarPartida } from "@/lib/analise-futebol.functions";
import { oportunidadesDaIA } from "@/lib/analise-futebol";
import { jogoAntesDoInicio, oportunidadesNoInicio, type JogoInicio } from "@/lib/oportunidades-inicio";
import { oddDaProb } from "@/lib/odd";
import { useAnalises } from "./AnalisesProvider";
import { EntrarApostas, useContaApostas } from "./ContaApostas";

export function OportunidadesInicio({ jogos, agora, carregando }: { jogos: JogoInicio[]; agora: number | null; carregando: boolean }) {
  const { analises, registrar } = useAnalises();
  const { userId } = useContaApostas();
  const analisar = useServerFn(analisarPartida);
  const [ocupado, setOcupado] = useState(false);
  const [entrar, setEntrar] = useState(false);
  const [progresso, setProgresso] = useState("");
  const [erro, setErro] = useState("");
  const [concluido, setConcluido] = useState(false);
  const candidatos = agora === null ? [] : jogos.filter((j) => jogoAntesDoInicio(j, agora) && oportunidadesDaIA(j).length > 0);
  const oportunidades = agora === null ? [] : oportunidadesNoInicio(jogos, analises, agora);
  async function gerar() {
    if (!userId) { setEntrar(true); return; }
    setOcupado(true); setErro(""); setConcluido(false);
    let falhas = 0;
    try {
      for (const [i, jogo] of candidatos.entries()) {
        if (!jogoAntesDoInicio(jogo, Date.now())) continue;
        setProgresso(`${i + 1} de ${candidatos.length} · ${jogo.casa} × ${jogo.fora}`);
        try {
          const r = await analisar({ data: { fixtureId: jogo.id } });
          if ("erro" in r) { setErro(r.erro); break; }
          registrar(jogo.id, { ...r, jogo });
        } catch { falhas++; }
      }
      if (falhas) setErro(`Não foi possível analisar ${falhas} partida(s). Tente novamente.`);
      setConcluido(true);
    } finally { setOcupado(false); setProgresso(""); }
  }
  return <section aria-label="Oportunidades da IA" className="mb-8 border-y border-border py-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0"><h2 className="flex items-center gap-2 font-display text-2xl uppercase"><BrainCircuit className="size-5 shrink-0 text-primary" />Melhores oportunidades da IA</h2><p className="mt-1 text-xs text-muted-foreground">Odd calculada 1,15–1,65 · Desfalques, mando e desempenho</p></div>
      <Button variant="outline" disabled={ocupado || carregando || agora === null || candidatos.length === 0} onClick={gerar}>{ocupado ? <LoaderCircle className="motion-safe:animate-spin" /> : <BrainCircuit />}{ocupado ? "Analisando…" : "Buscar oportunidades"}</Button>
    </div>
    <div aria-live="polite" className="mt-4">
      {ocupado && <p className="mb-3 break-words text-sm text-muted-foreground">{progresso}</p>}
      {oportunidades.length > 0 ? <ol className="divide-y divide-border">{oportunidades.map((o) => <li key={`${o.jogo.id}-${o.mercado.nome}`} className="py-4 first:pt-0">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold">{o.jogo.casa} × {o.jogo.fora}</p><p className="text-xs text-muted-foreground">{new Date(o.jogo.hora).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</p></div>{jogos.some((j) => j.id === o.jogo.id) && <Button size="icon" variant="ghost" aria-label={`Ver análise de ${o.jogo.casa} contra ${o.jogo.fora}`} title="Ver análise da partida" onClick={() => document.getElementById(`jogo-${o.jogo.id}`)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" })}><ArrowDown /></Button>}</div>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm"><strong>{o.mercado.nome}</strong><span className="text-primary">{o.mercado.prob}%</span><span className="rounded bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">odd {oddDaProb(o.mercado.prob)}</span></p>
        <p className="mt-2 break-words text-sm text-muted-foreground">{o.motivo}</p>
        <p className="mt-1 text-xs text-muted-foreground">Análise de {new Date(o.geradaEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
      </li>)}</ol> : <p className="text-sm text-muted-foreground">{carregando ? "Conferindo jogos…" : candidatos.length === 0 ? "Nenhuma partida pré-jogo atende à faixa de odds e às probabilidades mínimas agora." : concluido ? "A IA não recomendou oportunidades nas análises concluídas." : "Nenhuma análise recente para os jogos disponíveis."}</p>}
    </div>
    {entrar && !userId && <div className="mt-4"><p className="mb-2 text-sm">Entre para solicitar as oportunidades da IA.</p><EntrarApostas /></div>}
    {erro && <p role="alert" className="mt-3 break-words text-sm text-destructive">{erro}</p>}
  </section>;
}