import { SeloVelvet, SeloVelvetJogador, useOddsVelvet } from "@/components/OddVelvet";
import { PalitosJogadorNBA, useGraficosJogadoresNBA } from "@/components/GraficoJogadorNBA";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { useCupom } from "@/lib/cupom";
import { jogadoresNBA, multiplaOdd50NBA } from "@/lib/nba.functions";
import { emLotes } from "@/lib/fonte-futebol";
import type { JogoNBA } from "@/lib/nba";
import type { PernaOdd50 } from "@/lib/nba-odd50";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");
const num = (n: number) => String(n).replace(".", ",");

/** Selo da linha pelos últimos 5 e 10 jogos. */
function SeloLinha({ a }: { a: "boa" | "apertada" | "arriscada" }) {
  const cls = a === "boa" ? "bg-primary/15 text-primary" : a === "arriscada" ? "bg-destructive/15 text-destructive" : "bg-amber-500/20 text-amber-700 dark:text-amber-300";
  return <span className={`ml-2 rounded px-1.5 py-0.5 text-[11px] font-semibold ${cls}`}>{a === "boa" ? "✓ linha boa" : a === "arriscada" ? "✗ linha arriscada" : "~ linha apertada"}</span>;
}

/** Múltipla odd ~50: principais jogadores repetindo o último jogo, só mercados de odd alta. */
export function MultiplaOdd50NBA({ jogos, data }: { jogos: JogoNBA[]; data: string }) {
  const queryClient = useQueryClient();
  const cupom = useCupom();
  const navegar = useNavigate();
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [erro, setErro] = useState("");
  const chave = ["nba", "odd50", data];
  const guardada = useQuery({ queryKey: chave, queryFn: () => multiplaOdd50NBA({ data: { data, somenteGuardada: true } }), refetchInterval: 5 * 60_000 });
  const abertos = jogos.filter((j) => j.casa.id && j.fora.id && !j.encerrado && j.casa.placar === undefined && Date.parse(j.hora) > Date.now());

  async function montar() {
    setErro("");
    setProgresso({ feitos: 0, total: abertos.length });
    try {
      let feitos = 0;
      await emLotes(abertos, 2, async (j) => {
        const r = await jogadoresNBA({ data: { eventoId: j.id, hora: j.hora, casaId: j.casa.id ?? "", casa: j.casa.nome, foraId: j.fora.id ?? "", fora: j.fora.nome } }).catch(() => null);
        if (r) queryClient.setQueryData(["nba", "jogadores", j.id], r);
        setProgresso({ feitos: ++feitos, total: abertos.length });
      });
      const r = await multiplaOdd50NBA({ data: { data } });
      if ("erro" in r) setErro(r.erro ?? "");
      else queryClient.setQueryData(chave, r);
    } catch { setErro("Não foi possível montar agora. Tente de novo."); }
    finally { setProgresso(null); }
  }

  const r = guardada.data;
  const m = r && "multipla" in r ? r.multipla : null;
  const grafico = useGraficosJogadoresNBA(m?.pernas ?? [], jogos);
  const alt = useOddsVelvet((m?.pernas ?? []).map((p) => ({ esporte: "nba", jogo: p.jogo, hora: p.hora, mercado: `${p.jogador} · ${p.nome}`, fixture: p.eventoId })));
  return <section className="mb-6 rounded-xl border-2 border-amber-500/60 bg-amber-500/10 p-4" aria-label="Múltipla odd 50">
    <h2 className="font-semibold text-foreground">Múltipla odd ~50 · repetir o último jogo</h2>
    <p className="text-xs text-muted-foreground">Principais jogadores de cada time (30+ minutos, até 3 por time). A linha é o que cada um fez no último jogo e só entram mercados de odd alta (chance de 35% a 65%). O app junta as pernas com mais chance até a odd ficar entre 40 e 65. A primeira montada no dia fica guardada.</p>
    {guardada.isLoading ? <p className="mt-2 text-sm text-muted-foreground">Conferindo…</p>
      : m ? <>
        <ul className="mt-3 divide-y divide-border">{(m.pernas as (PernaOdd50 & { ok?: boolean; devolucao?: boolean; valor?: number })[]).map((p) => <li key={`${p.eventoId}-${p.jogadorId}-${p.estat}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0"><p className="text-foreground"><strong>{p.jogador}</strong> · {p.nome}{p.forma && <SeloLinha a={p.forma.avaliacao} />}</p><p className="text-xs text-muted-foreground">{p.jogo} · {hora(p.hora)} · fez {p.linha} no último jogo · {p.oddVelvet ? <span className="font-semibold text-emerald-300">odd Velvet {odd(p.oddEstimada)}</span> : <>odd estimada {odd(p.oddEstimada)}</>}{p.valor !== undefined ? ` · fez ${p.valor} hoje` : ""}</p>
            {p.forma && <p className="text-[11px] text-foreground">Média últimos 5: <strong>{num(p.forma.media5)}</strong> (bateu {p.forma.bateu5}/{p.forma.jogos5}) · últimos 10: <strong>{num(p.forma.media10)}</strong> (bateu {p.forma.bateu10}/{p.forma.jogos10}) · linha {p.linha}</p>}<SeloVelvetJogador chance={p.prob} velvet={alt({ esporte: "nba", jogo: p.jogo, mercado: `${p.jogador} · ${p.nome}` })} /><PalitosJogadorNBA grafico={grafico(p)} linha={p.linha} nome={p.nome} /></div>
          <span className="flex items-center gap-2"><Prob prob={p.prob} />{p.ok === true ? <span className="text-xs font-semibold text-primary">✓</span> : p.ok === false ? <span className="text-xs font-semibold text-destructive">✗</span> : p.devolucao ? <span className="text-xs text-muted-foreground">não jogou</span> : null}</span>
        </li>)}</ul>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
          <span className="text-foreground">Chance de acertar tudo: <strong><Prob prob={m.chance} /></strong></span>
          <span className="text-foreground">{m.pernas.every((p) => p.oddVelvet) ? "Odd (Velvet)" : m.pernas.some((p) => p.oddVelvet) ? "Odd (Velvet + estimada)" : "Odd estimada"}: <strong className="text-lg">{odd(m.oddEstimada)}</strong> <span className="text-xs text-muted-foreground">(justa {odd(m.oddJusta)})</span></span>
        </div>
        {m.ok === true ? <p className="mt-2 font-semibold text-primary">✓ Bateu!</p> : m.ok === false ? <p className="mt-2 font-semibold text-destructive">✗ Não bateu.</p> : null}
        {m.pernas.some((p) => (p as PernaOdd50).forma) ? <p className="mt-2 text-xs text-muted-foreground">Linha boa = média dos últimos 5 e dos últimos 10 acima da linha e bateu em 3+ dos 5. Arriscada = as duas médias abaixo e bateu em menos da metade dos 10. Apertada = no meio. Troque as pernas arriscadas por outras antes de apostar.</p>
          : <div className="mt-2 space-y-1"><p className="text-xs text-muted-foreground">Esta múltipla foi montada antes da análise dos últimos 5 e 10 jogos.</p>
            {m.ok === undefined && !progresso && m.pernas.every((p) => Date.parse(p.hora) > Date.now()) && <Button size="sm" variant="outline" onClick={() => void montar()}>Montar de novo com a análise</Button>}
            {progresso && <p className="animate-pulse text-xs text-muted-foreground">Analisando… jogo {progresso.feitos} de {progresso.total}.</p>}
            {erro && <p role="alert" className="text-xs text-destructive">{erro}</p>}</div>}
        <p className="mt-2 text-xs text-muted-foreground">Odd alta = chance baixa: espere acertar poucas vezes. Odds estimadas pela chance (a 99play não mostra odds de jogadores para o app); confira as linhas e odds reais na casa e use valor pequeno.</p>
        {m.ok === undefined && <Button size="sm" variant="outline" className="mt-2" onClick={() => { cupom.adicionar(m.pernas.map((p) => ({ fixture_id: Number(p.eventoId), jogo: p.jogo, mercado: `${p.jogador} · ${p.nome}`, probabilidade: p.prob }))); void navegar({ to: "/apostas", search: { esporte: "nba" } }); }}>Levar para o cupom e registrar</Button>}
      </>
      : abertos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogo desta data ainda por começar.</p>
      : progresso ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Analisando os jogadores… jogo {progresso.feitos} de {progresso.total}.</p>
      : <div className="mt-3 space-y-2"><Button onClick={() => void montar()}>Montar múltipla odd ~50</Button>{erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}</div>}
  </section>;
}
