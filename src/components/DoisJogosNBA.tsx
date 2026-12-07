import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { jogadoresNBA, destaquesDoisJogosNBA } from "@/lib/nba.functions";
import { emLotes } from "@/lib/fonte-futebol";
import type { JogoNBA } from "@/lib/nba";
import { Quadros, numBR, tomLinha } from "@/components/QuadrosNBA";
import { JANELAS_NJ, batidasNecessarias, type Destaque2J, type JanelaNJ } from "@/lib/nba-dois-jogos";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");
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
    <p className="mt-1 text-xs text-muted-foreground">Para cada jogador principal (24+ minutos, fora de dúvida), o mercado em que ele mais passou do normal {n === 1 ? "no último jogo" : `nos últimos ${n} jogos`}, com a média dele na temporada. A linha é a maior que ele bateu {n === 1 ? "no último jogo" : batidasNecessarias(n) === n ? `em todos os ${n}` : `em ${batidasNecessarias(n)} dos ${n}`} e que ainda tem boa chance; a chance de bater hoje é do app (temporada + últimos 10 jogos, ajustada ao adversário, jogo seguido e lavada). Só entram mercados 10%+ acima da média dele e com chance de 55% ou mais.</p>
    {progresso ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Lendo os jogadores… jogo {progresso.feitos} de {progresso.total}.</p>
      : lista === null ? (abertos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogo desta data ainda por começar.</p>
        : <div className="mt-3 space-y-2"><Button onClick={() => void buscar()}>Ver os destaques</Button>{erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}</div>)
      : lista.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogador em alta (10%+ acima da média) com chance de 55% ou mais hoje.</p>
      : <>
        <ul className="mt-2 divide-y divide-border">{mostrar.map((d) => <li key={`${d.eventoId}-${d.jogadorId}`} className="py-3 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-foreground"><strong>{d.jogador}</strong> <span className="text-xs text-muted-foreground">({d.time})</span></p>
              <p className="text-base font-semibold text-primary">{d.mercado} <span className="ml-1 rounded bg-primary/15 px-1.5 py-0.5 text-[11px]">{pct(d.destaque)} da média</span></p>
              <p className="text-[11px] text-muted-foreground">{d.jogo} · {hora(d.hora)} · odd estimada {odd(d.oddEstimada)}</p>
            </div>
            <span className="flex items-center gap-2"><Prob prob={d.prob} /><BotaoCupom sel={{ fixture_id: Number(d.eventoId), jogo: d.jogo, mercado: `${d.jogador} · ${d.mercado}`, probabilidade: Math.round(d.prob) }} /></span>
          </div>
          <Quadros itens={[
            { rotulo: "Linha", valor: `${d.linha}+`, tom: "neutro" },
            ...(d.ultimos.length === 1 ? [{ rotulo: "Último jogo", valor: String(d.ultimos[0]), tom: tomLinha(d.ultimos[0]!, d.linha) }]
              : [{ rotulo: `Média ${d.ultimos.length} jogos`, valor: numBR(d.mediaUltimos), sub: `bateu ${d.bateu} de ${d.ultimos.length}`, tom: tomLinha(d.mediaUltimos, d.linha) }]),
            { rotulo: "Média temporada", valor: numBR(d.mediaTemporada), sub: "nesse mercado", tom: tomLinha(d.mediaTemporada, d.linha) },
          ]} />
          {d.ultimos.length > 1 && <p className="mt-1 text-[11px] text-muted-foreground">Jogo a jogo (mais recente primeiro): {d.ultimos.map((v, i) => <span key={i} className={v >= d.linha ? "font-semibold text-primary" : "text-destructive"}>{i ? " · " : ""}{v}</span>)}</p>}
          {d.temporada && <div className="mt-1.5 flex flex-wrap gap-1 text-[11px]">
            <span className="text-muted-foreground">Temporada ({d.temporada.jogos} jogos):</span>
            {([["pts", d.temporada.pts], ["reb", d.temporada.reb], ["ast", d.temporada.ast], ["de 3", d.temporada.tres], ["min", d.temporada.min]] as const).map(([r, v]) =>
              <span key={r} className="rounded bg-muted px-1.5 py-0.5 text-foreground"><strong>{numBR(v)}</strong> {r}</span>)}
          </div>}
        </li>)}</ul>
        {lista.length > 12 && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setTodos(!todos)}>{todos ? "Mostrar menos" : `Ver todos (${lista.length})`}</Button>}
        <p className="mt-2 text-xs text-muted-foreground">Poucos jogos é pouca amostra: boa fase pode ser sorte ou adversário fraco. Por isso a chance usa a temporada inteira e os últimos 10 jogos. Quadro verde = passou da linha; vermelho = ficou abaixo. Odds estimadas pela chance; confira a linha e a odd reais na 99play.</p>
        <Button size="sm" variant="outline" className="mt-2" onClick={() => void buscar()}>Atualizar</Button>
      </>}
  </section>;
}
