import { useId, useState } from "react";
import { Scale, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { oportunidadesDaIA } from "@/lib/analise-futebol";
import type { JogoInicio } from "@/lib/oportunidades-inicio";
import { compararOdds } from "@/lib/comparar-odds";
import { oddDaProb } from "@/lib/odd";

export function CompararOdds({ jogos }: { jogos: JogoInicio[] }) {
  const id = useId();
  const [selecao, setSelecao] = useState("");
  const [cotacao, setCotacao] = useState("");
  const opcoes = jogos.flatMap((jogo) => oportunidadesDaIA(jogo).map((mercado) => ({ chave: `${jogo.id}:${mercado.nome}`, jogo, mercado })));
  const selecionada = opcoes.find((o) => o.chave === selecao) ?? opcoes[0];
  const resultado = selecionada ? compararOdds(selecionada.mercado.prob, cotacao) : null;
  return <section aria-label="Comparar odds com a 99play" className="mb-6 border-b border-border pb-6">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><Scale className="size-4 text-primary" />Estatísticas × 99play</h3><Button asChild size="sm" variant="ghost"><a href="https://99play.io/sports#/overview" target="_blank" rel="noopener noreferrer">99play<ExternalLink /></a></Button></div>
    {selecionada ? <>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_140px]">
        <div className="min-w-0"><label htmlFor={`${id}-mercado`} className="mb-1 block text-xs text-muted-foreground">Jogo e mercado</label><select id={`${id}-mercado`} className="field w-full min-w-0" value={selecionada.chave} onChange={(e) => { setSelecao(e.target.value); setCotacao(""); }}>{opcoes.map((o) => <option key={o.chave} value={o.chave}>{o.jogo.casa} × {o.jogo.fora} · {o.mercado.nome}</option>)}</select></div>
        <div><label htmlFor={`${id}-odd`} className="mb-1 block text-xs text-muted-foreground">Odd da 99play</label><input id={`${id}-odd`} inputMode="decimal" placeholder="Ex.: 1,55" value={cotacao} onChange={(e) => setCotacao(e.target.value)} className="field w-full" /></div>
      </div>
      <p className="mt-3 break-words text-sm">{selecionada.jogo.casa} × {selecionada.jogo.fora} · <strong>{selecionada.mercado.nome}</strong></p>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm"><span>Estatísticas: {selecionada.mercado.prob}%</span><span className="rounded bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">odd {oddDaProb(selecionada.mercado.prob)}</span>{resultado && <span>99play: <strong>{resultado.oddCasa.toFixed(2).replace(".", ",")}</strong></span>}</p>
      <div aria-live="polite">{resultado && <p className="mt-2 text-sm font-semibold">{resultado.comparacao === "igual" ? "A cotação da casa é igual à odd estatística." : `A cotação da casa está ${resultado.comparacao} da odd estatística.`}</p>}{cotacao && !resultado && <p className="mt-2 text-sm text-destructive">Informe uma cotação válida maior que 1.</p>}</div>
      <p className="mt-2 text-xs text-muted-foreground">Cotação informada manualmente · Mesmo mercado, linha e período da partida · Sem garantia de retorno.</p>
    </> : <p className="mt-3 text-sm text-muted-foreground">Nenhum mercado disponível dentro dos critérios da IA para comparar.</p>}
  </section>;
}