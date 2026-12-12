import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "lucide-react";
import { linkEvento99 } from "@/lib/odds-99play";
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
    {t.estilo && <p className="mt-1 text-foreground">Jeito de jogar: <strong>{n1(t.estilo.chutes)}</strong> finalizações por jogo{t.estilo.bloqueados !== null ? ` (${n1(t.estilo.bloqueados)} bloqueadas)` : ""} · cede {n1(t.estilo.chutesCedidos)}{t.estilo.posse !== null ? ` · ${t.estilo.posse}% de posse` : ""}</p>}
  </div>;
}

/** Botão "Escanteios no campeonato": mínimo, máximo e média de cada time em todos os jogos do campeonato. */
function Botao99({ evento99 }: { evento99: number }) {
  return <Button asChild size="sm" variant="outline"><a href={linkEvento99(evento99)} target="_blank" rel="noreferrer" aria-label="Abrir os escanteios deste jogo na 99play"><ExternalLink className="h-4 w-4" />Abrir na 99play</a></Button>;
}

// Abre sozinho em todos os jogos (pedido do usuário): no máximo 3 consultas ao mesmo tempo para não sobrecarregar a API.
let emAndamento = 0;
const fila: (() => void)[] = [];
async function naFila<T>(f: () => Promise<T>): Promise<T> {
  if (emAndamento >= 3) await new Promise<void>((ok) => fila.push(ok));
  emAndamento++;
  try { return await f(); } finally { emAndamento--; fila.shift()?.(); }
}

export function EscanteiosJogo({ fixture, evento99 }: { fixture: number; evento99?: number | undefined }) {
  const [aberto, setAberto] = useState(true);
  const { userId } = useContaApostas();
  const ler = useServerFn(escanteiosDoJogo);
  const q = useQuery({ queryKey: ["escanteios", fixture], queryFn: () => naFila(() => ler({ data: { fixture } })), enabled: aberto && !!userId, staleTime: 60 * 60_000, refetchOnWindowFocus: false });
  if (!aberto) return <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setAberto(true)}>Escanteios no campeonato</Button>{evento99 && <Botao99 evento99={evento99} />}</div>;
  const r = q.data;
  return <section className="mt-2 rounded-lg border border-accent/40 bg-accent/5 p-3" aria-label="Escanteios no campeonato">
    <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold text-foreground">Escanteios no campeonato{r && "campeonato" in r ? ` · ${r.campeonato}` : ""}</h4>{evento99 && <Botao99 evento99={evento99} />}</div>
    {!userId ? <p className="mt-1 text-xs text-muted-foreground">Entre na sua conta para consultar (usa a cota da API de futebol).</p>
      : q.isLoading ? <p className="mt-1 animate-pulse text-xs text-muted-foreground">Lendo todos os jogos dos dois times no campeonato… na primeira vez pode levar até um minuto.</p>
      : !r || "erro" in r ? <div className="mt-1 space-y-1"><p role="alert" className="text-xs text-destructive">{r && "erro" in r ? r.erro : "Não foi possível consultar agora."}</p><Button size="sm" variant="outline" onClick={() => void q.refetch()} disabled={q.isFetching}>{q.isFetching ? "Consultando…" : "Tentar de novo"}</Button></div>
      : <>
        <p className="mt-1 text-[11px] text-muted-foreground">Temporada {r.temporada} · {r.diag.comEstatisticas} de {r.diag.jogos} jogos lidos na API de futebol{q.isFetching ? " · atualizando…" : ""} · <button type="button" className="text-accent underline" onClick={() => void q.refetch()}>Atualizar</button></p>
        {r.aviso && <p className="mt-1 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-100">{r.aviso}</p>}
        <div className="mt-2 grid gap-2 sm:grid-cols-2"><Time t={r.casa} /><Time t={r.fora} /></div>
        <p className="mt-2 text-sm text-foreground">Previsão para este jogo: <strong>~{n1(r.previsao.media)} escanteios</strong>{Math.abs(r.previsao.media - r.previsao.semEstilo) >= 0.1 && <span className="text-xs text-muted-foreground"> (só pelas médias: {n1(r.previsao.semEstilo)})</span>}</p>
        {(r.previsao.fatorCasa !== 1 || r.previsao.fatorFora !== 1) && <p className="text-xs text-muted-foreground">Ajuste pelo jeito de jogar: {r.casa.nome} {r.previsao.fatorCasa >= 1 ? "+" : ""}{Math.round((r.previsao.fatorCasa - 1) * 100)}% · {r.fora.nome} {r.previsao.fatorFora >= 1 ? "+" : ""}{Math.round((r.previsao.fatorFora - 1) * 100)}% (quem finaliza muito contra quem cede muitas finalizações tende a ganhar mais escanteios)</p>}
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{r.previsao.linhas.map((l) => <li key={l.linha}>Mais de {String(l.linha).replace(".", ",")}: <Prob prob={Math.round(l.mais)} /> · Menos: <Prob prob={Math.round(100 - l.mais)} /></li>)}</ul>
        <p className="mt-1 text-[11px] text-muted-foreground">Só jogos encerrados do campeonato. Previsão = o que cada time cobra + o que o adversário sofre, ajustado pelo jeito de jogar (finalizações feitas × cedidas), somando os dois lados.</p>
      </>}
  </section>;
}
