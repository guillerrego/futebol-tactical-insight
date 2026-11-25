import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BrainCircuit, LoaderCircle, ShieldAlert, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntrarApostas, useContaApostas } from "./ContaApostas";
import { analisarPartida } from "@/lib/analise-futebol.functions";
import { contextoDaAnalise, type DadosAnalise, type RespostaAnalise } from "@/lib/analise-futebol";
import { oddDaProb } from "@/lib/odd";
import type { Mercado } from "@/lib/mercados";

export function AnalisePartida({ jogo }: { jogo: DadosAnalise & { id: number } }) {
  const analisar = useServerFn(analisarPartida);
  const { userId } = useContaApostas();
  const [ocupado, setOcupado] = useState(false);
  const [entrar, setEntrar] = useState(false);
  const [erro, setErro] = useState("");
  const [resposta, setResposta] = useState<{ analise: RespostaAnalise; mercados: Mercado[]; geradaEm: string } | null>(null);
  const contexto = contextoDaAnalise(jogo);
  async function gerar() {
    if (!userId) { setEntrar(true); return; }
    setOcupado(true); setErro("");
    try {
      const r = await analisar({ data: { fixtureId: jogo.id } });
      if ("erro" in r) setErro(r.erro);
      else setResposta(r);
    } catch { setErro("Não foi possível concluir a análise. Confira sua conexão e sua conta."); }
    finally { setOcupado(false); }
  }
  const perfil = (nome: string, p: typeof contexto.casa, mando: string) => <div className="min-w-0">
    <p className="text-sm font-semibold break-words">{nome} · {mando}</p>
    <p className="mt-1 text-xs text-muted-foreground">{p.amostra ? `${p.amostra} jogos · ${p.golsFeitos} gols feitos / ${p.golsSofridos} sofridos por jogo` : "Sem histórico nesse mando"}</p>
  </div>;
  return <section className="mt-4 border-t border-border pt-4" aria-label={`Análise de ${jogo.casa} contra ${jogo.fora}`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 font-semibold text-primary"><BrainCircuit className="size-4" />Análise das oportunidades</h3>
      <Button size="sm" variant="outline" disabled={ocupado} onClick={gerar}>
        {ocupado ? <LoaderCircle className="motion-safe:animate-spin" /> : <BrainCircuit />}{ocupado ? "Analisando…" : resposta ? "Reanalisar com IA" : "Analisar com IA"}
      </Button>
    </div>
    <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="size-3.5" />{jogo.casa} mandante · {jogo.fora} visitante</div>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">{perfil(jogo.casa, contexto.casa, "em casa")}{perfil(jogo.fora, contexto.fora, "fora")}</div>
    {entrar && !userId && <div className="mt-4"><p className="mb-2 text-sm">Entre para solicitar a análise com IA.</p><EntrarApostas /></div>}
    {erro && <p role="alert" className="mt-3 break-words text-sm text-destructive">{erro}</p>}
    {resposta && <div aria-live="polite" className="mt-4 space-y-3 text-sm leading-relaxed break-words">
      <p>{resposta.analise.resumo}</p>
      <dl className="space-y-2">
        {([["Mando de campo", resposta.analise.mando], [jogo.casa, resposta.analise.perfilCasa], [jogo.fora, resposta.analise.perfilFora], ["Desfalques", resposta.analise.desfalques]] as const).map(([titulo, texto]) => <div key={titulo}><dt className="font-semibold">{titulo}</dt><dd className="text-muted-foreground">{texto}</dd></div>)}
      </dl>
      {resposta.analise.oportunidades.length ? <ul className="divide-y divide-border">{resposta.analise.oportunidades.map((o) => {
        const m = resposta.mercados.find((m) => m.nome === o.nome);
        if (!m) return null;
        return <li key={o.nome} className="py-3"><p className="flex flex-wrap items-center gap-2"><strong>{o.nome}</strong><span className="text-primary">{m.prob}%</span><span className="rounded bg-destructive px-1.5 py-0.5 text-xs text-destructive-foreground">odd {oddDaProb(m.prob)}</span></p><p className="mt-1 text-muted-foreground">{o.motivo}</p></li>;
      })}</ul> : <p className="text-muted-foreground">Sem oportunidade pré-jogo recomendada com odd calculada de 1,29 a 1,80 e os mínimos de probabilidade atuais.</p>}
      <div className="border-l-2 border-destructive pl-3"><p className="flex items-center gap-2 font-semibold"><ShieldAlert className="size-4" />Pontos de atenção</p><ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">{resposta.analise.riscos.map((r, i) => <li key={i}>{r}</li>)}</ul></div>
      <p className="text-xs text-muted-foreground">Análise de {new Date(resposta.geradaEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · Probabilidades estimadas, sem garantia de retorno.</p>
    </div>}
  </section>;
}