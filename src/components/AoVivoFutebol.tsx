import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { useContaApostas } from "@/components/ContaApostas";
import { aoVivoFutebol, panoramaFutebolIA } from "@/lib/futebol-aovivo.functions";

const d1 = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
const ICONE = { gol: "⚽", cartao: "🟨", vermelho: "🟥", substituicao: "🔁", var: "📺", outro: "•" } as const;

/** Acompanhar um jogo de futebol ao vivo (1 leitura por minuto, só com a tela aberta) e o panorama da IA até o fim. */
export function AoVivoFutebol({ fixture, hora }: { fixture: number; hora: string }) {
  const [aberto, setAberto] = useState(false);
  const { userId } = useContaApostas();
  const ler = useServerFn(aoVivoFutebol), panorama = useServerFn(panoramaFutebolIA);
  const q = useQuery({ queryKey: ["futebol-ao-vivo", fixture], queryFn: () => ler({ data: { fixture } }), enabled: aberto && !!userId, refetchInterval: 60_000, refetchIntervalInBackground: false });
  const ia = useMutation({ mutationFn: () => panorama({ data: { fixture } }) });
  const t = Date.parse(hora);
  if (!(Date.now() > t - 5 * 60_000 && Date.now() < t + 150 * 60_000)) return null;
  if (!aberto) return <Button size="sm" className="mt-2" onClick={() => setAberto(true)}>🔴 Acompanhar ao vivo</Button>;
  const r = q.data;
  const j = r && "jogo" in r ? r.jogo : null, p = r && "jogo" in r ? r.projecao : null;
  return <section className="mt-2 rounded-lg border-2 border-destructive/50 bg-destructive/5 p-3" aria-label="Jogo ao vivo">
    {!userId ? <p className="text-xs text-muted-foreground">Entre na sua conta para acompanhar ao vivo (usa a cota da API de futebol).</p>
      : q.isLoading ? <p className="animate-pulse text-xs text-muted-foreground">Lendo o jogo ao vivo…</p>
      : !j ? <p role="alert" className="text-xs text-destructive">{r && "erro" in r ? r.erro : "Não foi possível ler o jogo."}</p>
      : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-base font-bold text-foreground">{j.casa} {j.gc} × {j.gf} {j.fora}</p>
          <span className="rounded bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">{j.encerrado ? "Encerrado" : j.status === "HT" ? "Intervalo" : `${j.minuto}'`}</span>
        </div>
        {j.stats && <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-0.5 text-xs">
          {([["Posse", "posse", "%"], ["Finalizações", "chutes", ""], ["No gol", "noGol", ""], ["Escanteios", "escanteios", ""], ["Cartões", "cartoes", ""], ["Faltas", "faltas", ""]] as const).map(([nome, k, suf]) => <div key={k} className="contents">
            <span className="text-right font-semibold text-foreground">{j.stats!.casa[k]}{suf}</span><span className="text-center text-muted-foreground">{nome}</span><span className="font-semibold text-foreground">{j.stats!.fora[k]}{suf}</span>
          </div>)}
        </div>}
        {j.eventos.some((e) => e.tipo !== "outro") && <ul className="mt-2 max-h-28 space-y-0.5 overflow-y-auto text-xs text-muted-foreground">{[...j.eventos].reverse().filter((e) => e.tipo !== "outro").map((e, i) => <li key={i}>{e.minuto}' {ICONE[e.tipo]} {e.time === "casa" ? j.casa : j.fora} · {e.texto}</li>)}</ul>}
        {p && <div className="mt-2 border-t border-border pt-2 text-xs">
          <p className="text-foreground">Até o apito final (~{Math.round(p.restante)} min): <strong>~{d1(p.golsRestantes)} gols</strong>{p.escRestantes !== null ? <> e <strong>~{d1(p.escRestantes)} escanteios</strong></> : null} a mais</p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground">{p.linhasGols.map((l) => <span key={l.linha}>Mais de {d1(l.linha)} gols: <Prob prob={Math.round(l.mais)} /></span>)}</p>
          {p.linhasEsc.length > 0 && <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground">{p.linhasEsc.map((l) => <span key={l.linha}>Mais de {d1(l.linha)} esc.: <Prob prob={Math.round(l.mais)} /></span>)}</p>}
          {p.motivos.length > 0 && <p className="mt-1 flex flex-wrap gap-1">{p.motivos.map((m) => <span key={m} className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-foreground">{m}</span>)}</p>}
        </div>}
        <div className="mt-3 rounded-lg border border-primary/50 bg-primary/5 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-foreground">🤖 Panorama da IA até o apito final</h4>
            {j.emAndamento && <Button size="sm" variant="outline" disabled={ia.isPending} onClick={() => ia.mutate()}>{ia.isPending ? "Pensando…" : ia.data && "texto" in ia.data ? "Atualizar panorama" : "Gerar panorama"}</Button>}
          </div>
          {ia.data && "erro" in ia.data && <p role="alert" className="mt-1 text-xs text-destructive">{ia.data.erro}</p>}
          {ia.data && "texto" in ia.data ? <>
            <div className="mt-2 whitespace-pre-line text-sm text-foreground">{ia.data.texto}</div>
            <p className="mt-1 text-[11px] text-muted-foreground">Gerado aos {ia.data.minuto}'{ia.data.reutilizado ? " (mesmo momento do jogo, sem novo custo)" : ""}. Leitura da IA, não certeza.</p>
          </> : !ia.isPending && <p className="mt-1 text-[11px] text-muted-foreground">A IA lê o placar, os eventos, as estatísticas ao vivo, a projeção e a análise pré-jogo, e diz o que tende a acontecer até o fim. Cada geração usa créditos de IA; o mesmo momento do jogo (5 minutos) é reaproveitado.</p>}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Atualiza a cada 1 minuto enquanto aberto{q.isFetching ? " · atualizando…" : ""}. A fonte chega com atraso e a casa vê antes.</p>
      </>}
  </section>;
}
