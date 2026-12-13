import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { jogadoresNBA, notasJogadoresNBA } from "@/lib/nba.functions";
import { emLotes } from "@/lib/fonte-futebol";
import type { JogoNBA } from "@/lib/nba";
import type { NotaJogadorNBA } from "@/lib/nba-notas";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const num = (n: number) => String(n).replace(".", ",");
/** Cor da nota: 20+ muito boa, 10–19 normal, abaixo de 10 fraca. */
const cor = (n: number) => (n >= 20 ? "text-primary font-bold" : n < 10 ? "text-amber-500" : "text-foreground");
type Filtro = "todos" | "alta" | "baixa";

/** "⭐ Nota dos jogadores": nota da partida (Game Score) no último jogo, média dos últimos 5 e da temporada. */
export function NotasNBA({ jogos, data }: { jogos: JogoNBA[]; data: string }) {
  const queryClient = useQueryClient();
  const [lista, setLista] = useState<NotaJogadorNBA[] | null>(null);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const abertos = jogos.filter((j) => j.casa.id && j.fora.id && !j.encerrado && j.casa.placar === undefined && Date.parse(j.hora) > Date.now());

  async function buscar() {
    setErro("");
    setProgresso({ feitos: 0, total: abertos.length });
    try {
      let feitos = 0;
      await emLotes(abertos, 2, async (j) => {
        const r = await jogadoresNBA({ data: { eventoId: j.id, hora: j.hora, casaId: j.casa.id ?? "", casa: j.casa.nome, foraId: j.fora.id ?? "", fora: j.fora.nome } }).catch(() => null);
        if (r) queryClient.setQueryData(["nba", "jogadores", j.id], r);
        setProgresso({ feitos: ++feitos, total: abertos.length });
      });
      const r = await notasJogadoresNBA({ data: { data } });
      if ("erro" in r) setErro(r.erro); else setLista(r.lista);
    } catch { setErro("Não foi possível buscar agora. Tente de novo."); }
    finally { setProgresso(null); }
  }

  const filtrada = (lista ?? []).filter((x) => filtro === "todos" || x.tendencia === filtro);
  const porJogo = [...filtrada.reduce((m, d) => m.set(d.eventoId, [...(m.get(d.eventoId) ?? []), d]), new Map<string, NotaJogadorNBA[]>())]
    .map(([id, itens]) => ({ id, jogo: itens[0]!.jogo, hora: itens[0]!.hora, itens: [...itens].sort((a, b) => b.media5 - a.media5) }))
    .sort((a, b) => a.hora.localeCompare(b.hora));
  return <section className="mb-6 rounded-xl border border-border bg-card p-4" aria-label="Nota dos jogadores">
    <h2 className="font-semibold text-foreground">⭐ Nota dos jogadores</h2>
    <p className="mt-1 text-xs text-muted-foreground">Nota de cada partida pelo Game Score (pontos, arremessos, lances livres, rebotes, assistências, roubos e tocos, menos erros e faltas): ~10 é um jogo médio, 20 muito bom, 30+ atuação de estrela. "Em alta" = média dos últimos 5 jogos pelo menos 3 pontos (e 15%) acima da temporada. Só jogadores com 20+ minutos; quem está fora do jogo não aparece.</p>
    {progresso ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Lendo os jogadores… jogo {progresso.feitos} de {progresso.total}. Na primeira vez pode demorar.</p>
      : lista === null ? (abertos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogo desta data ainda por começar.</p>
        : <div className="mt-3 space-y-2"><Button onClick={() => void buscar()}>Ver as notas</Button>{erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}</div>)
      : <>
        <div className="mt-2 flex flex-wrap gap-1">{([["todos", "Todos"], ["alta", "📈 Em alta"], ["baixa", "📉 Em baixa"]] as const).map(([k, t]) =>
          <Button key={k} size="sm" variant={filtro === k ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => setFiltro(k)}>{t}</Button>)}</div>
        {!porJogo.length ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogador {filtro === "alta" ? "em alta" : filtro === "baixa" ? "em baixa" : "com nota"} nos jogos de hoje.</p>
          : <div className="mt-2 space-y-3">{porJogo.map((g) => <div key={g.id} className="rounded-lg border border-border">
            <p className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-sm"><strong className="text-foreground">{g.jogo}</strong><span className="text-xs text-muted-foreground">{hora(g.hora)}</span></p>
            <div className="overflow-x-auto px-2"><table className="w-full min-w-[460px] text-left text-sm">
              <thead className="text-[11px] text-muted-foreground"><tr><th className="py-1 pr-2">Jogador</th><th className="pr-2 text-right">Último</th><th className="pr-2 text-right">Últ. 5</th><th className="pr-2 text-right">Temporada</th><th className="text-right">Últimos 5 jogos</th></tr></thead>
              <tbody>{g.itens.map((x) => <tr key={x.jogadorId} className="border-t border-border">
                <td className="py-1.5 pr-2"><span className="text-foreground">{x.tendencia === "alta" ? "📈 " : x.tendencia === "baixa" ? "📉 " : ""}<strong>{x.jogador}</strong></span>
                  <span className="block text-[11px] text-muted-foreground">{x.time} · {num(x.minutos)} min{x.duvida ? " · dúvida" : ""}</span></td>
                <td className={`pr-2 text-right ${cor(x.ultima)}`}>{num(x.ultima)}</td>
                <td className={`pr-2 text-right ${cor(x.media5)}`}>{num(x.media5)}</td>
                <td className="pr-2 text-right text-muted-foreground">{num(x.temporada)}</td>
                <td className="text-right text-xs">{x.ultimas.map((n, i) => <span key={i} className={`ml-1 ${cor(n)}`}>{num(n)}</span>)}</td>
              </tr>)}</tbody>
            </table></div>
          </div>)}</div>}
        <Button className="mt-3" size="sm" variant="outline" onClick={() => void buscar()}>Atualizar</Button>
      </>}
  </section>;
}
