import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { pontuacaoTimesNBA } from "@/lib/nba.functions";
import type { JogoMarca, PontuacaoTimeNBA } from "@/lib/nba-pontuacao";

const num = (n: number) => String(n).replace(".", ",");
const dia = (h: string) => new Date(h).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
type Ordem = "maior" | "menor" | "media" | "ritmo" | "nome";
const RITMO = { alto: "rápido", "médio": "médio", baixo: "lento" } as const;
const EFIC = { alto: "eficiente", "médio": "médio", baixo: "fraco" } as const;
const corNivel = (n: "alto" | "médio" | "baixo") => (n === "alto" ? "text-primary" : n === "baixo" ? "text-amber-500" : "text-foreground");

function Marca({ m }: { m: JogoMarca | null }) {
  if (!m) return <span className="text-muted-foreground">—</span>;
  return <><strong className="text-foreground">{m.pontos}</strong><span className="block text-[11px] text-muted-foreground">{m.casa ? "vs" : "@"} {m.adversario} · {dia(m.hora)}</span></>;
}

/** Aba "Pontuação": menor e maior pontuação de cada time da NBA na temporada. */
export function PontuacaoNBA() {
  const q = useQuery({ queryKey: ["nba", "pontuacao-times"], queryFn: () => pontuacaoTimesNBA(), staleTime: 10 * 60_000 });
  const [ordem, setOrdem] = useState<Ordem>("maior");
  const valor = (t: PontuacaoTimeNBA) => ordem === "maior" ? -(t.maior?.pontos ?? 0) : ordem === "menor" ? (t.menor?.pontos ?? 999) : ordem === "media" ? -t.media : ordem === "ritmo" ? -(t.estilo?.posses ?? 0) : 0;
  const lista = [...(q.data ?? [])].sort((a, b) => valor(a) - valor(b) || a.nome.localeCompare(b.nome));

  return <section className="rounded-xl border border-border bg-card p-4" aria-label="Pontuação dos times">
    <h2 className="font-semibold text-foreground">Menor e maior pontuação de cada time</h2>
    <p className="text-xs text-muted-foreground">Pontos marcados por cada time nos jogos encerrados desta temporada (regular + playoffs). Embaixo de cada time, o jeito de jogar: ritmo (posses de bola por jogo; rápido = terço mais acelerado da liga, lento = o mais cadenciado), pontos a cada 100 posses e quanto arremessa de 3. Dados da ESPN.</p>
    <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">Ordenar por:
      {([["maior", "Maior"], ["menor", "Menor"], ["media", "Média"], ["ritmo", "Ritmo"], ["nome", "Nome"]] as const).map(([v, n]) =>
        <button key={v} type="button" onClick={() => setOrdem(v)} className={`rounded-md px-2 py-1 font-semibold ${ordem === v ? "bg-primary text-primary-foreground" : "border border-border hover:text-foreground"}`}>{n}</button>)}
    </div>
    {q.isLoading ? <p className="mt-3 animate-pulse text-sm text-muted-foreground">Buscando os jogos dos 30 times…</p>
      : q.isError ? <p role="alert" className="mt-3 text-sm text-destructive">Não foi possível buscar agora. Tente de novo mais tarde.</p>
      : <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm">
        <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3">Time</th><th className="pr-3 text-right">Jogos</th><th className="pr-3 text-right">Menor</th><th className="pr-3 text-right">Maior</th><th className="text-right">Média</th></tr></thead>
        <tbody>{lista.map((t) => <tr key={t.id} className="border-t border-border align-top text-foreground">
          <td className="py-2 pr-3"><span className="flex items-center gap-2">{t.logo && <img src={t.logo} alt="" className="h-5 w-5" />}<span className="font-medium">{t.nome}</span></span>
            {t.estilo && <span className="mt-0.5 block text-[11px] text-muted-foreground">Ritmo <strong className={corNivel(t.estilo.ritmo)}>{RITMO[t.estilo.ritmo]}</strong> ({num(t.estilo.posses)} posses/jogo) · ataque {EFIC[t.estilo.eficiencia]} ({num(t.estilo.pontos100)} pts/100) · {t.estilo.tres}% dos arremessos de 3</span>}</td>
          <td className="py-2 pr-3 text-right text-muted-foreground">{t.jogos}</td>
          <td className="py-2 pr-3 text-right"><Marca m={t.menor} /></td>
          <td className="py-2 pr-3 text-right"><Marca m={t.maior} /></td>
          <td className="py-2 text-right font-semibold">{t.jogos ? num(t.media) : "—"}</td>
        </tr>)}</tbody>
      </table></div>}
  </section>;
}
