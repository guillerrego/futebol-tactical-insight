import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { useContaApostas } from "@/components/ContaApostas";
import { escanteiosDoJogo } from "@/lib/escanteios.functions";
import type { EscanteiosTime } from "@/lib/futebol-especiais";

const n1 = (x: number) => x.toFixed(1).replace(".", ",");

function Time({ t }: { t: EscanteiosTime & { nome: string } }) {
  return <div className="rounded-lg border border-border p-2 text-xs">
    <p className="font-semibold text-foreground">{t.nome} <span className="font-normal text-muted-foreground">· {t.jogos} jogos</span></p>
    <p className="text-foreground">Cobrou: mínimo <strong>{t.favor.min}</strong> · máximo <strong>{t.favor.max}</strong> · média {n1(t.favor.media)}</p>
    <p className="text-muted-foreground">Sofreu: mínimo {t.contra.min} · máximo {t.contra.max} · média {n1(t.contra.media)}</p>
    <p className="text-muted-foreground">Total nos jogos dele: mínimo {t.total.min} · máximo {t.total.max} · média {n1(t.total.media)} · passou de 9,5 em {t.acima["9.5"] ?? 0}/{t.jogos}</p>
  </div>;
}

/** Botão "Escanteios no campeonato": mínimo, máximo e média de cada time em todos os jogos do campeonato. */
export function EscanteiosJogo({ fixture }: { fixture: number }) {
  const [aberto, setAberto] = useState(false);
  const { userId } = useContaApostas();
  const ler = useServerFn(escanteiosDoJogo);
  const q = useQuery({ queryKey: ["escanteios", fixture], queryFn: () => ler({ data: { fixture } }), enabled: aberto && !!userId, staleTime: 60 * 60_000, refetchOnWindowFocus: false });
  if (!aberto) return <Button size="sm" variant="outline" className="mt-2" onClick={() => setAberto(true)}>Escanteios no campeonato</Button>;
  const r = q.data;
  return <section className="mt-2 rounded-lg border border-accent/40 bg-accent/5 p-3" aria-label="Escanteios no campeonato">
    <h4 className="text-sm font-semibold text-foreground">Escanteios no campeonato{r && "campeonato" in r ? ` · ${r.campeonato}` : ""}</h4>
    {!userId ? <p className="mt-1 text-xs text-muted-foreground">Entre na sua conta para consultar (usa a cota da API de futebol).</p>
      : q.isLoading ? <p className="mt-1 animate-pulse text-xs text-muted-foreground">Lendo todos os jogos dos dois times no campeonato… na primeira vez pode levar até um minuto.</p>
      : !r || "erro" in r ? <p className="mt-1 text-xs text-destructive">{r && "erro" in r ? r.erro : "Não foi possível consultar agora."}</p>
      : <>
        <div className="mt-2 grid gap-2 sm:grid-cols-2"><Time t={r.casa} /><Time t={r.fora} /></div>
        <p className="mt-2 text-sm text-foreground">Previsão para este jogo: <strong>~{n1(r.previsao.media)} escanteios</strong></p>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{r.previsao.linhas.map((l) => <li key={l.linha}>Mais de {String(l.linha).replace(".", ",")}: <Prob prob={Math.round(l.mais)} /> · Menos: <Prob prob={Math.round(100 - l.mais)} /></li>)}</ul>
        <p className="mt-1 text-[11px] text-muted-foreground">Só jogos encerrados do campeonato. Previsão = o que cada time cobra + o que o adversário sofre, somando os dois lados.</p>
      </>}
  </section>;
}
