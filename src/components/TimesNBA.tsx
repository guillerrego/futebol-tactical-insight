import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { jogosTimeNBA, listaTimesNBA } from "@/lib/nba.functions";

const CHAVE = "craque-nba-time";
const num = (n: number) => String(n).replace(".", ",");
const dia = (h: string) => new Date(h).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** Aba "Times": todos os jogos da temporada do time escolhido, com os pontos de cada um e o resumo. */
export function TimesNBA() {
  const [timeId, setTimeId] = useState("");
  useEffect(() => { try { const t = localStorage.getItem(CHAVE); if (t) setTimeId(t); } catch { /* sem armazenamento */ } }, []);
  const escolher = (id: string) => { setTimeId(id); try { localStorage.setItem(CHAVE, id); } catch { /* sem armazenamento */ } };
  const times = useQuery({ queryKey: ["nba", "times"], queryFn: () => listaTimesNBA(), staleTime: 24 * 3600_000 });
  const q = useQuery({ queryKey: ["nba", "time", timeId], queryFn: () => jogosTimeNBA({ data: { timeId } }), enabled: !!timeId, staleTime: 5 * 60_000 });
  const time = times.data?.find((t) => t.id === timeId);
  const r = q.data?.resumo;

  return <section className="space-y-4" aria-label="Times">
    <div className="rounded-xl border border-border bg-card p-4">
      <label htmlFor="time-nba" className="text-sm font-semibold text-foreground">Escolha o time</label>
      <select id="time-nba" value={timeId} onChange={(e) => escolher(e.target.value)} disabled={!times.data}
        className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground">
        <option value="">{times.isLoading ? "Carregando times…" : times.isError ? "Não foi possível carregar os times" : "Selecione…"}</option>
        {times.data?.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
      </select>
    </div>

    {timeId && (q.isLoading ? <p className="text-center text-sm text-muted-foreground animate-pulse">Buscando os jogos…</p>
      : q.isError ? <p role="alert" className="text-center text-sm text-destructive">Não foi possível buscar os jogos agora. Tente de novo.</p>
      : r && q.data && (q.data.partidas.length === 0 ? <p className="text-center text-sm text-muted-foreground">Nenhum jogo encerrado nesta temporada ainda.</p> : <>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2">{time?.logo && <img src={time.logo} alt="" className="h-8 w-8" />}<h2 className="font-display text-xl uppercase text-foreground">{time?.nome}</h2></div>
          <p className="mt-1 text-sm text-muted-foreground">{r.jogos} jogos · <strong className="text-foreground">{r.vitorias}V – {r.derrotas}D</strong></p>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3">Pontos</th><th className="pr-3 text-right">Média</th><th className="pr-3 text-right">Mínimo</th><th className="pr-3 text-right">Máximo</th><th className="pr-3 text-right">Em casa</th><th className="pr-3 text-right">Fora</th><th className="pr-3 text-right">Últ. 5</th><th className="text-right">Últ. 10</th></tr></thead>
            <tbody>{([["Marcados", r.feitos, "feitos"], ["Sofridos", r.sofridos, "sofridos"], ["Total do jogo", r.total, "total"]] as const).map(([nome, f, k]) =>
              <tr key={nome} className="border-t border-border text-foreground"><td className="py-1.5 pr-3 font-medium">{nome}</td><td className="pr-3 text-right font-semibold">{num(f.media)}</td><td className="pr-3 text-right">{f.min}</td><td className="pr-3 text-right">{f.max}</td>
                <td className="pr-3 text-right">{r.emCasa.jogos ? num(r.emCasa[k]) : "—"}</td><td className="pr-3 text-right">{r.fora.jogos ? num(r.fora[k]) : "—"}</td>
                <td className="pr-3 text-right">{r.ultimos5 ? num(r.ultimos5[k]) : "—"}</td><td className="text-right">{r.ultimos10 ? num(r.ultimos10[k]) : "—"}</td></tr>)}
            </tbody>
          </table></div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="font-semibold text-foreground">Todos os jogos da temporada</h3>
          <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3">Data</th><th className="pr-3">Adversário</th><th className="pr-3 text-right">Placar</th><th className="pr-3 text-right">Total</th><th className="text-right"></th></tr></thead>
            <tbody>{q.data.partidas.map((p) => { const venceu = p.feitos > p.sofridos; return (
              <tr key={p.id} className="border-t border-border text-foreground">
                <td className="py-1.5 pr-3 text-muted-foreground">{dia(p.hora)}</td>
                <td className="pr-3">{p.casa ? "vs" : "@"} {p.adversario}</td>
                <td className="pr-3 text-right font-semibold">{p.feitos} – {p.sofridos}</td>
                <td className="pr-3 text-right">{p.feitos + p.sofridos}</td>
                <td className={`text-right text-xs font-bold ${venceu ? "text-primary" : "text-destructive"}`}>{venceu ? "V" : "D"}</td>
              </tr>); })}
            </tbody>
          </table></div>
          <p className="mt-2 text-[11px] text-muted-foreground">Placar = pontos do {time?.sigla || "time"} – pontos do adversário · "vs" = em casa, "@" = fora · Temporada regular e playoffs, dados da ESPN.</p>
        </div>
      </>))}
  </section>;
}
