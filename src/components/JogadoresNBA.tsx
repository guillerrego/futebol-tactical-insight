import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useCupom } from "@/lib/cupom";
import { Prob } from "@/components/Prob";
import { jogadoresNBA } from "@/lib/nba.functions";
import { LIMITE_JOGADOR_NBA, ULTIMOS_JOGADOR_NBA } from "@/lib/nba-jogadores";
import type { JogoNBA } from "@/lib/nba";

const INICIAL = 12;
const decimal = (n: number) => n.toFixed(1).replace(".", ",");

/** Mercados de jogadores com alta chance, calculados só quando o usuário pede (sem custo de IA). */
export function JogadoresNBA({ j }: { j: JogoNBA }) {
  const [aberto, setAberto] = useState(false);
  const [todos, setTodos] = useState(false);
  const cupom = useCupom();
  const pode = Boolean(j.casa.id && j.fora.id) && !j.encerrado && j.casa.placar === undefined;
  const q = useQuery({
    queryKey: ["nba", "jogadores", j.id],
    queryFn: () => jogadoresNBA({ data: { eventoId: j.id, hora: j.hora, casaId: j.casa.id ?? "", casa: j.casa.nome, foraId: j.fora.id ?? "", fora: j.fora.nome } }),
    enabled: aberto && pode,
    staleTime: 15 * 60_000,
  });
  if (!pode) return null;
  if (!aberto) return <div className="mt-3 border-t border-border pt-3 text-center">
    <Button size="sm" variant="outline" onClick={() => setAberto(true)}>Mercados de jogadores</Button>
  </div>;
  const r = q.data;
  const lista = r && "mercados" in r ? r.mercados : [];
  const visiveis = todos ? lista : lista.slice(0, INICIAL);
  return <section className="mt-3 border-t border-border pt-3" aria-label="Mercados de jogadores">
    <h3 className="text-sm font-semibold text-foreground">Mercados de jogadores · {LIMITE_JOGADOR_NBA}% ou mais</h3>
    <p className="text-xs text-muted-foreground">Calculado com os jogos da temporada (metade) e os últimos {ULTIMOS_JOGADOR_NBA} jogos (metade) de cada jogador, usando só jogos com minutagem parecida com a atual quando há jogos suficientes, e ajustado ao adversário, a jogo seguido e a risco de lavada. Para cada jogador, a linha mais alta que passa de {LIMITE_JOGADOR_NBA}%. Desfalques confirmados ficam de fora. Embaixo de cada mercado, para comparar: 70% da média ajustada aos minutos que o jogador vem jogando (últimos 5 jogos) e quantas vezes ele bateu essa linha em jogos com minutagem parecida.</p>
    {q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Lendo as estatísticas da temporada… a primeira vez pode levar alguns segundos.</p>
      : q.isError || (r && "erro" in r) ? <div className="mt-2 flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-destructive">{r && "erro" in r ? r.erro : "Não foi possível carregar os jogadores."}</p><Button size="sm" variant="outline" onClick={() => void q.refetch()}>Tentar de novo</Button></div>
      : lista.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum mercado de jogador com {LIMITE_JOGADOR_NBA}% ou mais neste jogo.</p>
      : <>
        <ul className="mt-3 divide-y divide-border">{visiveis.map((m) => <li key={`${m.jogadorId}-${m.estat}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0">
            <p className="text-foreground"><strong>{m.jogador}</strong> · {m.nome}{m.duvida && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-xs text-amber-200">Dúvida no boletim</span>}</p>
            <p className="text-xs text-muted-foreground">{m.time} · média {decimal(m.media)} · bateu {m.temporada.acertos}/{m.temporada.jogos} · últimos {m.ultimos.jogos}: {m.ultimos.acertos}/{m.ultimos.jogos}{m.ajustes?.length ? " (já com os ajustes)" : ""}</p>
            {m.ajustes?.length ? <p className="mt-1 flex flex-wrap gap-1">{m.ajustes.map((a) => <span key={a} className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-foreground">{a}</span>)}</p> : null}
            {m.setenta && <p className="text-xs text-muted-foreground">70% da média pela minutagem (~{Math.round(m.setenta.minutos)} min, média ajustada {decimal(m.setenta.mediaAjustada)}): <strong className="text-foreground">{m.setenta.linha}+</strong> · {m.setenta.amostraPequena ? <>poucos jogos com {m.setenta.faixa[0]}–{m.setenta.faixa[1]} min, usando a temporada: {m.setenta.temporada.acertos}/{m.setenta.temporada.jogos}</> : <>em jogos com {m.setenta.faixa[0]}–{m.setenta.faixa[1]} min: {m.setenta.temporada.acertos}/{m.setenta.temporada.jogos}</>} · <Prob prob={m.setenta.prob} /></p>}
          </div>
          <span className="flex items-center gap-2"><Prob prob={m.prob} />{(() => {
            const sel = { fixture_id: Number(j.id), jogo: `${j.fora.nome} @ ${j.casa.nome}`, mercado: `${m.jogador} · ${m.nome}`, probabilidade: m.prob };
            const no = cupom.tem(sel);
            return <Button size="sm" variant={no ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => no ? cupom.remover(sel) : cupom.adicionar([sel])} aria-pressed={no}>{no ? "✓ No cupom" : "+ Cupom"}</Button>;
          })()}</span>
        </li>)}</ul>
        {lista.length > INICIAL && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setTodos(!todos)}>{todos ? "Mostrar menos" : `Ver todos (${lista.length})`}</Button>}
        <p className="mt-2 text-xs text-muted-foreground">Sem odds da casa: confira a linha na 99play antes de apostar. Sem garantia de acerto.</p>
      </>}
  </section>;
}
