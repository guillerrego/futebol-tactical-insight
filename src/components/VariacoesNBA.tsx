import { temValor } from "@/lib/ev-minimo";
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { compararVariacoesNBA, palpitesVariacoesNBA } from "@/lib/nba-variacoes";
import { registrarPalpitesNBA } from "@/lib/nba-palpites.functions";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import type { JogoNBA } from "@/lib/nba";
import type { TotalNBA99 } from "@/lib/odds-99play-nba";
import { linkEvento99 } from "@/lib/odds-99play";
import { SeloValorNBA } from "@/components/SeloValorNBA";
import { valorNBA } from "@/lib/nba-valor";
import { useCalibracao } from "@/lib/use-calibracao";

export function VariacoesNBA({ jogos, totais }: { jogos: JogoNBA[]; totais: TotalNBA99[] }) {
  const [agora, setAgora] = useState(0);
  const [todas, setTodas] = useState(false);
  const [erroRegistro, setErroRegistro] = useState(false);
  const gravar = useServerFn(registrarPalpitesNBA);
  const queryClient = useQueryClient();
  useEffect(() => {
    setAgora(Date.now());
    const timer = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const comparacoes = agora ? compararVariacoesNBA(jogos, totais, agora) : [];
  const palpites = palpitesVariacoesNBA(comparacoes);
  const cal = useCalibracao();
  const comVisiveis = comparacoes.map((c) => ({ c, linhas: c.linhas.filter((l) => l.elegivel && temValor(valorNBA(cal.corrigir("nbaTotais", l.prob), l.odd).ev)) })).filter((x) => x.linhas.length > 0);
  const assinatura = JSON.stringify(palpites);
  useEffect(() => {
    if (!palpites.length) return;
    let ativo = true;
    async function registrar() {
      try {
        for (let i = 0; i < palpites.length; i += 100) await gravar({ data: { palpites: palpites.slice(i, i + 100) } });
        if (ativo) setErroRegistro(false);
        await queryClient.invalidateQueries({ queryKey: ["nba", "historico-palpites"] });
      } catch { if (ativo) setErroRegistro(true); }
    }
    void registrar();
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinatura, gravar, queryClient]);
  return <section className="mb-6 border-y border-border py-5" aria-label="Variações de total de pontos">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold text-foreground">Variações de total de pontos · 99play · −6 a +6</h2>
      <div className="flex gap-1" role="group" aria-label="Filtro das linhas">
        <Button size="sm" variant={todas ? "outline" : "default"} onClick={() => setTodas(false)} aria-pressed={!todas}>Melhor variação</Button>
        <Button size="sm" variant={todas ? "default" : "outline"} onClick={() => setTodas(true)} aria-pressed={todas}>Todas as linhas</Button>
      </div>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">Só linhas EV+ com 70% ou mais. "Melhor variação": a de maior chance entre elas; o histórico continua guardando a variação de maior chance de cada jogo. Probabilidade estimada com os últimos 15 jogos e desfalques. Histórico: vezes em que o total da partida passou ou ficou abaixo da linha, separado por equipe — não é taxa de acerto do modelo.</p>
    {erroRegistro && <p className="mt-2 text-sm text-destructive">Não foi possível guardar as variações no histórico. Tente novamente ao atualizar a página.</p>}
    {comparacoes.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Sem linhas alternativas disponíveis para os jogos não iniciados desta data.</p>}
    {comparacoes.length > 0 && comVisiveis.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Nenhuma variação EV+ (70% ou mais e odd que paga mais do que a chance vale) nos jogos desta data.</p>}
    {comVisiveis.map(({ c, linhas: evs }) => {
      // Só linhas EV+ na tela (pedido do usuário); "melhor" = a de maior chance entre elas.
      const melhor = evs.filter((l) => l.linha !== c.principal).sort((a, b) => b.prob - a.prob)[0];
      const linhas = todas ? evs : melhor ? [melhor] : [];
      return <div key={c.id} className="mt-5 border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">{c.fora} @ {c.casa}</h3>
          <Button asChild size="sm" variant="outline"><a href={linkEvento99(c.eventoId)} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />Abrir na 99play</a></Button>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Total previsto: {c.previsto.toFixed(1)} · Linha principal: {c.principal} · Intervalo: {c.principal - 6} a {c.principal + 6}</p>
        {linhas.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{todas ? "Nenhuma linha EV+ neste intervalo." : "Neste jogo só a linha principal é EV+ (veja no quadro acima)."}</p> : <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs">
          <thead className="text-muted-foreground"><tr><th className="py-2 pr-3">Total da partida</th><th className="pr-3">Odd 99play</th><th className="pr-3">Chance estimada</th><th className="pr-3">Histórico {c.casa}</th><th>Histórico {c.fora}</th><th></th></tr></thead>
          <tbody>{linhas.map((l) => <tr key={`${l.linha}:${l.sentido}`} className="border-t border-border text-foreground">
            <td className="whitespace-nowrap py-2 pr-3">{l.sentido === "mais" ? "Mais" : "Menos"} de {l.linha}{l.linha === c.principal ? " · principal" : ""}</td>
            <td className="pr-3">{l.odd.toFixed(2)}</td><td className="pr-3"><span className="flex flex-wrap items-center gap-1"><Prob prob={Math.round(l.prob * 10) / 10} /><SeloValorNBA prob={l.prob} odd={l.odd} /></span></td>
            <td className="pr-3">{l.casa.acertos}/{l.casa.jogos}{l.casa.devolucoes > 0 ? ` · ${l.casa.devolucoes} igual` : ""}</td>
            <td>{l.fora.acertos}/{l.fora.jogos}{l.fora.devolucoes > 0 ? ` · ${l.fora.devolucoes} igual` : ""}</td>
            <td className="pl-2"><BotaoCupom sel={{ fixture_id: Number(c.id), jogo: `${c.fora} @ ${c.casa}`, mercado: `${l.sentido === "mais" ? "Mais" : "Menos"} de ${l.linha} pontos`, probabilidade: Math.round(l.prob * 10) / 10 }} /></td>
          </tr>)}</tbody>
        </table></div>}
      </div>;
    })}
    {comparacoes.some((c) => c.linhas.some((l) => Number.isInteger(l.linha))) && <p className="mt-3 text-xs text-muted-foreground">Linha inteira: total igual à linha é devolução, não acerto nem perda.</p>}
  </section>;
}