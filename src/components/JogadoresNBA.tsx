import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { TabelaPalpites } from "@/components/TabelaPalpites";
import { BotaoCupom } from "@/components/BotaoCupom";
import { jogadoresNBA } from "@/lib/nba.functions";
import { LIMITE_JOGADOR_NBA } from "@/lib/nba-jogadores";
import type { JogoNBA } from "@/lib/nba";
import { ajusteDeRisco, oddMinimaNBA } from "@/lib/nba-valor";
import { useCalibracao } from "@/lib/use-calibracao";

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
  if (!pode) return null;
  if (!aberto) return <div className="mt-3 border-t border-border pt-3 text-center">
    <Button size="sm" variant="outline" onClick={() => setAberto(true)}>Mercados de jogadores</Button>
  </div>;
  const r = q.data;
  const lista = r && "mercados" in r ? r.mercados : [];
  const visiveis = todos ? lista : lista.slice(0, INICIAL);
  return <section className="mt-3 border-t border-border pt-3" aria-label="Mercados de jogadores">
    <h3 className="text-sm font-semibold text-foreground">Mercados de jogadores · {LIMITE_JOGADOR_NBA}% ou mais</h3>
    {q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Lendo as estatísticas da temporada… a primeira vez pode levar alguns segundos.</p>
      : q.isError || (r && "erro" in r) ? <div className="mt-2 flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-destructive">{r && "erro" in r ? r.erro : "Não foi possível carregar os jogadores."}</p><Button size="sm" variant="outline" onClick={() => void q.refetch()}>Tentar de novo</Button></div>
      : lista.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum mercado de jogador com {LIMITE_JOGADOR_NBA}% ou mais neste jogo.</p>
      : <>
        {r && "alertas" in r && r.alertas?.length ? <div role="note" className="mt-3 space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">
          {r.alertas.map((a) => <p key={a.texto}>⚠ {a.texto}</p>)}
          <p className="text-amber-200/80">As chances abaixo já descontam isso, mas o risco de errar é maior: prefira linhas mais baixas ou outro jogo.</p>
        </div> : null}
        <TabelaPalpites linhas={visiveis.map((m) => { const real = cal.corrigir("nbaJogadores", m.prob); return {
          chave: `${m.jogadorId}-${m.estat}`, palpite: <>{m.jogador} · {m.nome}</>, sub: m.time, chance: m.prob,
          oddTexto: `≥ ${oddMinimaNBA(real).toFixed(2).replace(".", ",")}`,
          ...(m.duvida ? { selo: <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-200">dúvida</span> } : {}),
          acoes: <BotaoCupom sel={{ fixture_id: Number(j.id), jogo: `${j.fora.nome} @ ${j.casa.nome}`, mercado: `${m.jogador} · ${m.nome}`, probabilidade: m.prob }} />,
          detalhes: <div className="space-y-1">
            <p>Média {decimal(m.media)} · bateu {m.temporada.acertos}/{m.temporada.jogos} na temporada · últimos {m.ultimos.jogos}: {m.ultimos.acertos}/{m.ultimos.jogos}{real < m.prob - 0.9 ? ` · chance real pelo histórico ~${Math.round(real)}%` : ""}</p>
            {m.ajustes?.length ? <p className="flex flex-wrap gap-1">{m.ajustes.map((a) => <span key={a} className={`rounded px-1.5 py-0.5 text-[11px] ${ajusteDeRisco(a) ? "bg-amber-500/20 font-semibold text-amber-200" : "bg-accent/15 text-foreground"}`}>{ajusteDeRisco(a) ? `⚠ ${a}` : a}</span>)}</p> : null}
            {m.setenta && <p>70% da média pela minutagem (~{Math.round(m.setenta.minutos)} min): {m.setenta.linha}+ · {m.setenta.temporada.acertos}/{m.setenta.temporada.jogos} · {Math.round(m.setenta.prob)}%</p>}
          </div>,
        }; })} />
        {lista.length > INICIAL && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setTodos(!todos)}>{todos ? "Mostrar menos" : `Ver todos (${lista.length})`}</Button>}
      </>}
  </section>;
}
