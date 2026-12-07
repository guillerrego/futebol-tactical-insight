import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { BotaoCupom } from "@/components/BotaoCupom";
import { TabelaPalpites } from "@/components/TabelaPalpites";
import { jogadoresNBA, destaquesDoisJogosNBA } from "@/lib/nba.functions";
import { emLotes } from "@/lib/fonte-futebol";
import type { JogoNBA } from "@/lib/nba";
import { JANELAS_NJ, type Destaque2J, type JanelaNJ } from "@/lib/nba-dois-jogos";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const num = (n: number) => String(n).replace(".", ",");
const pct = (d: number) => `${d >= 1 ? "+" : ""}${Math.round((d - 1) * 100)}%`;

/** Forma nos últimos N jogos (2, 3, 5 ou 10): o mercado em que cada principal jogador mais se destacou. */
export function DoisJogosNBA({ jogos, data }: { jogos: JogoNBA[]; data: string }) {
  const queryClient = useQueryClient();
  const [lista, setLista] = useState<Destaque2J[] | null>(null);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [erro, setErro] = useState("");
  const [todos, setTodos] = useState(false);
  const [n, setN] = useState<JanelaNJ>(1);
  const abertos = jogos.filter((j) => j.casa.id && j.fora.id && !j.encerrado && j.casa.placar === undefined && Date.parse(j.hora) > Date.now());

  async function buscar(janela: JanelaNJ = n) {
    setErro("");
    setProgresso({ feitos: 0, total: abertos.length });
    try {
      let feitos = 0;
      await emLotes(abertos, 2, async (j) => {
        const r = await jogadoresNBA({ data: { eventoId: j.id, hora: j.hora, casaId: j.casa.id ?? "", casa: j.casa.nome, foraId: j.fora.id ?? "", fora: j.fora.nome } }).catch(() => null);
        if (r) queryClient.setQueryData(["nba", "jogadores", j.id], r);
        setProgresso({ feitos: ++feitos, total: abertos.length });
      });
      const r = await destaquesDoisJogosNBA({ data: { data, n: janela } });
      if ("erro" in r) setErro(r.erro); else setLista(r.lista);
    } catch { setErro("Não foi possível buscar agora. Tente de novo."); }
    finally { setProgresso(null); }
  }

  const mostrar = (lista ?? []).slice(0, todos ? 60 : 12);
  return <section className="mb-6 rounded-xl border border-border bg-card p-4" aria-label="Forma nos 2 últimos jogos">
    <h2 className="font-semibold text-foreground">🔥 Forma {n === 1 ? "no último jogo" : `nos últimos ${n} jogos`}</h2>
    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">Usar os últimos
      {JANELAS_NJ.map((x) => <Button key={x} size="sm" variant={x === n ? "default" : "outline"} className="h-7 px-2 text-xs" disabled={!!progresso}
        onClick={() => { setN(x); if (lista !== null) void buscar(x); }}>{x === 1 ? "último" : x}</Button>)}</div>
    <p className="mt-1 text-xs text-muted-foreground">Para cada jogador principal (24+ minutos, fora de dúvida), o mercado em que ele mais passou do normal {n === 1 ? "no último jogo" : `nos últimos ${n} jogos`}, com chance de 55%+ hoje.</p>
    {progresso ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Lendo os jogadores… jogo {progresso.feitos} de {progresso.total}.</p>
      : lista === null ? (abertos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogo desta data ainda por começar.</p>
        : <div className="mt-3 space-y-2"><Button onClick={() => void buscar()}>Ver os destaques</Button>{erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}</div>)
      : lista.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogador em alta (10%+ acima da média) com chance de 55% ou mais hoje.</p>
      : <>
        <TabelaPalpites linhas={mostrar.map((d) => ({
          chave: `${d.eventoId}-${d.jogadorId}`, palpite: <>{d.jogador} · {d.mercado}</>, sub: `${d.jogo} · ${hora(d.hora)}`,
          chance: d.prob, odd: d.oddEstimada, oddEstimada: true,
          acoes: <BotaoCupom sel={{ fixture_id: Number(d.eventoId), jogo: d.jogo, mercado: `${d.jogador} · ${d.mercado}`, probabilidade: Math.round(d.prob) }} />,
          detalhes: <div className="space-y-0.5">
            <p>{d.ultimos.length === 1 ? <>Último jogo: <strong className="text-foreground">{d.ultimos[0]}</strong></> : <>Últimos {d.ultimos.length}: <strong className="text-foreground">{d.ultimos.join(" · ")}</strong> (bateu {d.bateu} de {d.ultimos.length})</>} · média nesse mercado {num(d.mediaTemporada)} ({pct(d.destaque)})</p>
            {d.temporada && <p>Média na temporada ({d.temporada.jogos} jogos): {num(d.temporada.pts)} pts · {num(d.temporada.reb)} reb · {num(d.temporada.ast)} ast · {num(d.temporada.tres)} de 3 · {num(d.temporada.min)} min</p>}
          </div>,
        }))} />
        {lista.length > 12 && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setTodos(!todos)}>{todos ? "Mostrar menos" : `Ver todos (${lista.length})`}</Button>}
        <Button size="sm" variant="outline" className="mt-2" onClick={() => void buscar()}>Atualizar</Button>
      </>}
  </section>;
}
