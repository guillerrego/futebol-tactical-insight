import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { BotaoCupom } from "@/components/BotaoCupom";
import { Prob } from "@/components/Prob";
import { jogadoresNBA } from "@/lib/nba.functions";
import { LIMITE_JOGADOR_NBA, ULTIMOS_JOGADOR_NBA } from "@/lib/nba-jogadores";
import type { JogoNBA } from "@/lib/nba";
import { ajusteDeRisco, oddMinimaNBA } from "@/lib/nba-valor";
import { useCalibracao } from "@/lib/use-calibracao";
import { GraficoPalitos } from "@/components/GraficoPalitos";
import { SeloVelvetJogador, useOddsVelvet } from "@/components/OddVelvet";

const INICIAL = 12;
const decimal = (n: number) => n.toFixed(1).replace(".", ",");

/** Mercados de jogadores com alta chance, calculados só quando o usuário pede (sem custo de IA). */
export function JogadoresNBA({ j }: { j: JogoNBA }) {
  const [aberto, setAberto] = useState(false);
  const [todos, setTodos] = useState(false);
  const cal = useCalibracao();
  const pode = Boolean(j.casa.id && j.fora.id) && !j.encerrado && j.casa.placar === undefined;
  const q = useQuery({
    queryKey: ["nba", "jogadores", j.id],
    queryFn: () => jogadoresNBA({ data: { eventoId: j.id, hora: j.hora, casaId: j.casa.id ?? "", casa: j.casa.nome, foraId: j.fora.id ?? "", fora: j.fora.nome } }),
    enabled: aberto && pode,
    staleTime: 15 * 60_000,
  });
  const jogoNome = `${j.fora.nome} @ ${j.casa.nome}`;
  const velvet = useOddsVelvet(q.data && "mercados" in q.data ? q.data.mercados.slice(0, 80).map((m) => ({ esporte: "nba", jogo: jogoNome, hora: j.hora, mercado: `${m.jogador} · ${m.nome}`, fixture: j.id })) : []);
  if (!pode) return null;
  if (!aberto) return <div className="mt-3 border-t border-border pt-3 text-center">
    <Button size="sm" variant="outline" onClick={() => setAberto(true)}>Mercados de jogadores</Button>
  </div>;
  const r = q.data;
  const lista = r && "mercados" in r ? r.mercados : [];
  const visiveis = todos ? lista : lista.slice(0, INICIAL);
  return <section className="mt-3 border-t border-border pt-3" aria-label="Mercados de jogadores">
    <h3 className="text-sm font-semibold text-foreground">Mercados de jogadores · {LIMITE_JOGADOR_NBA}% ou mais</h3>
    <p className="text-xs text-muted-foreground">Calculado com os jogos da temporada (metade) e os últimos {ULTIMOS_JOGADOR_NBA} jogos (metade) de cada jogador, usando só jogos com minutagem parecida com a atual quando há jogos suficientes, e ajustado ao adversário, a jogo seguido, a risco de lavada e à nota da partida (jogador em alta ou em baixa pela nota ganha ou perde até 5%). Para cada jogador, a linha mais alta que passa de {LIMITE_JOGADOR_NBA}%. Desfalques confirmados ficam de fora. Cada jogador só aparece nos mercados do que faz de melhor (pontuador, reboteiro, passador ou chutador de 3, pela média dele comparada com a de um jogador de rotação), com a posição do elenco da ESPN. Embaixo de cada mercado, para comparar: 70% da média ajustada aos minutos que o jogador vem jogando (últimos 5 jogos) e quantas vezes ele bateu essa linha em jogos com minutagem parecida.</p>
    {q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Lendo as estatísticas da temporada… a primeira vez pode levar alguns segundos.</p>
      : q.isError || (r && "erro" in r) ? <div className="mt-2 flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-destructive">{r && "erro" in r ? r.erro : "Não foi possível carregar os jogadores."}</p><Button size="sm" variant="outline" onClick={() => void q.refetch()}>Tentar de novo</Button></div>
      : lista.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum mercado de jogador com {LIMITE_JOGADOR_NBA}% ou mais neste jogo.</p>
      : <>
        {r && "alertas" in r && r.alertas?.length ? <div role="note" className="mt-3 space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">
          {r.alertas.map((a) => <p key={a.texto}>⚠ {a.texto}</p>)}
          <p className="text-amber-200/80">As chances abaixo já descontam isso, mas o risco de errar é maior: prefira linhas mais baixas ou outro jogo.</p>
        </div> : null}
        <ul className="mt-3 divide-y divide-border">{visiveis.map((m) => <li key={`${m.jogadorId}-${m.estat}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0">
            <p className="text-foreground"><strong>{m.jogador}</strong> · {m.nome}{m.duvida && <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-xs text-amber-200">Dúvida no boletim</span>}</p>
            <p className="text-xs text-muted-foreground">{m.time} · média {decimal(m.media)} · bateu {m.temporada.acertos}/{m.temporada.jogos} · últimos {m.ultimos.jogos}: {m.ultimos.acertos}/{m.ultimos.jogos}{m.funcao ? ` · ${m.funcao.posicao ? `${m.funcao.posicao}, ` : ""}${m.funcao.rotulo.toLowerCase()}` : ""}{m.ajustes?.length ? " (já com os ajustes)" : ""}{m.nota ? <> · ⭐ nota {String(m.nota.ultima).replace(".", ",")} no último jogo, {String(m.nota.media5).replace(".", ",")} nos últimos 5{m.nota.tendencia === "alta" ? " 📈" : m.nota.tendencia === "baixa" ? " 📉" : ""}</> : null}</p>
            {m.grafico?.length ? <GraficoPalitos jogos={m.grafico} linha={m.linha} rotulo={`bateu ${m.nome} nos últimos ${m.grafico.length}`} /> : null}
            {m.ajustes?.length ? <p className="mt-1 flex flex-wrap gap-1">{m.ajustes.map((a) => <span key={a} className={`rounded px-1.5 py-0.5 text-[11px] ${ajusteDeRisco(a) ? "bg-amber-500/20 font-semibold text-amber-200" : "bg-accent/15 text-foreground"}`}>{ajusteDeRisco(a) ? `⚠ ${a}` : a}</span>)}</p> : null}
            {m.setenta && <p className="text-xs text-muted-foreground">70% da média pela minutagem (~{Math.round(m.setenta.minutos)} min, média ajustada {decimal(m.setenta.mediaAjustada)}): <strong className="text-foreground">{m.setenta.linha}+</strong> · {m.setenta.amostraPequena ? <>poucos jogos com {m.setenta.faixa[0]}–{m.setenta.faixa[1]} min, usando a temporada: {m.setenta.temporada.acertos}/{m.setenta.temporada.jogos}</> : <>em jogos com {m.setenta.faixa[0]}–{m.setenta.faixa[1]} min: {m.setenta.temporada.acertos}/{m.setenta.temporada.jogos}</>} · <Prob prob={m.setenta.prob} /></p>}
          </div>
          <span className="flex items-center gap-2"><span className="flex flex-col items-end"><Prob prob={m.prob} /><span className="text-[11px] text-muted-foreground" title="Abaixo dessa odd a casa paga menos do que a chance vale">vale com odd ≥ {oddMinimaNBA(cal.corrigir("nbaJogadores", m.prob)).toFixed(2).replace(".", ",")}</span>{cal.corrigir("nbaJogadores", m.prob) < m.prob - 0.9 && <span className="text-[11px] text-amber-200" title="Corrigida pelo que os palpites de jogadores acertaram de verdade nesta faixa">real ~{Math.round(cal.corrigir("nbaJogadores", m.prob))}%</span>}<SeloVelvetJogador chance={cal.corrigir("nbaJogadores", m.prob)} velvet={velvet({ esporte: "nba", jogo: jogoNome, mercado: `${m.jogador} · ${m.nome}` })} /></span><BotaoCupom sel={{ fixture_id: Number(j.id), jogo: `${j.fora.nome} @ ${j.casa.nome}`, mercado: `${m.jogador} · ${m.nome}`, probabilidade: m.prob }} /></span>
        </li>)}</ul>
        {lista.length > INICIAL && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setTodos(!todos)}>{todos ? "Mostrar menos" : `Ver todos (${lista.length})`}</Button>}
        <p className="mt-2 text-xs text-muted-foreground">A 99play não passa odds de jogadores ao app: o selo "Velvet" mostra a odd real da Velvet Spin quando ela tem a mesma linha, com o valor (EV) pela chance corrigida. Na 99play, só aposte se a odd for igual ou maior que a do "vale com odd ≥". Sem garantia de acerto.</p>
      </>}
  </section>;
}
