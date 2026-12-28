import { SeloVelvet, SeloVelvetJogador, useOddsVelvet } from "@/components/OddVelvet";
import { PalitosJogadorNBA, useGraficosJogadoresNBA } from "@/components/GraficoJogadorNBA";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useNavigate } from "@tanstack/react-router";
import { useCupom } from "@/lib/cupom";
import { Prob } from "@/components/Prob";
import { jogadoresNBA, multiplaNBA } from "@/lib/nba.functions";
import { emLotes } from "@/lib/fonte-futebol";
import type { JogoNBA } from "@/lib/nba";
import type { MultiplaNBA as Multipla } from "@/lib/nba-multipla";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

/** Múltipla do dia: 3–4 jogadores com 80% ou mais, um por jogo. A primeira montada no dia fica guardada. */
export function MultiplaNBA({ jogos, data }: { jogos: JogoNBA[]; data: string }) {
  const queryClient = useQueryClient();
  const cupom = useCupom();
  const navegar = useNavigate();
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [erro, setErro] = useState("");
  const guardada = useQuery({ queryKey: ["nba", "multipla", data], queryFn: () => multiplaNBA({ data: { data, somenteGuardada: true } }) });
  const abertos = jogos.filter((j) => j.casa.id && j.fora.id && !j.encerrado && j.casa.placar === undefined && Date.parse(j.hora) > Date.now());

  async function montar() {
    setErro("");
    setProgresso({ feitos: 0, total: abertos.length });
    try {
      // Lê os jogadores jogo a jogo (mostra o andamento e deixa tudo pronto para a múltipla).
      let feitos = 0;
      await emLotes(abertos, 2, async (j) => {
        const r = await jogadoresNBA({ data: { eventoId: j.id, hora: j.hora, casaId: j.casa.id ?? "", casa: j.casa.nome, foraId: j.fora.id ?? "", fora: j.fora.nome } }).catch(() => null);
        if (r) queryClient.setQueryData(["nba", "jogadores", j.id], r);
        setProgresso({ feitos: ++feitos, total: abertos.length });
      });
      const r = await multiplaNBA({ data: { data } });
      if ("erro" in r) setErro(r.erro);
      else queryClient.setQueryData(["nba", "multipla", data], r);
    } catch { setErro("Não foi possível montar a múltipla agora. Tente de novo."); }
    finally { setProgresso(null); }
  }

  const r = guardada.data;
  const m: Multipla | null = r && "multipla" in r ? r.multipla : null;
  const grafico = useGraficosJogadoresNBA(m?.pernas ?? [], jogos);
  const alt = useOddsVelvet((m?.pernas ?? []).map((p) => ({ esporte: "nba", jogo: p.jogo, hora: p.hora, mercado: `${p.jogador} · ${p.nome}`, fixture: p.eventoId })));
  return <section className="mb-6 rounded-xl border-2 border-primary bg-primary/10 p-4" aria-label="Múltipla do dia">
    <h2 className="font-semibold text-foreground">Múltipla do dia · jogadores</h2>
    <p className="text-xs text-muted-foreground">Jogadores com 80% ou mais, só um por jogo, com odd total entre 1,45 e 1,85 e a maior chance de acertar tudo. A primeira múltipla montada no dia fica guardada no histórico.</p>
    {guardada.isLoading ? <p className="mt-2 text-sm text-muted-foreground">Conferindo a múltipla do dia…</p>
      : m ? <>
        <ul className="mt-3 divide-y divide-border">{m.pernas.map((p) => <li key={`${p.eventoId}-${p.jogadorId}-${p.estat}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0"><p className="text-foreground"><strong>{p.jogador}</strong> · {p.nome}</p><p className="text-xs text-muted-foreground">{p.jogo} · {hora(p.hora)} · {p.oddVelvet ? <span className="font-semibold text-emerald-300">odd Velvet {odd(p.oddEstimada)}</span> : <>odd estimada {odd(p.oddEstimada)}</>}</p><SeloVelvetJogador chance={p.prob} velvet={alt({ esporte: "nba", jogo: p.jogo, mercado: `${p.jogador} · ${p.nome}` })} /><PalitosJogadorNBA grafico={grafico(p)} linha={p.linha} nome={p.nome} /></div>
          <Prob prob={p.prob} />
        </li>)}</ul>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
          <span className="text-foreground">Chance de acertar tudo: <strong><Prob prob={m.chance} /></strong></span>
          <span className="text-foreground">{m.pernas.every((p) => p.oddVelvet) ? "Odd (Velvet)" : m.pernas.some((p) => p.oddVelvet) ? "Odd (Velvet + estimada)" : "Odd estimada"}: <strong>{odd(m.oddEstimada)}</strong> <span className="text-xs text-muted-foreground">(justa {odd(m.oddJusta)})</span></span>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Odds estimadas pela probabilidade, já descontando a margem típica da casa. Confira as linhas e odds reais na 99play antes de apostar. Sem garantia de acerto.</p>
        {(m.oddEstimada < 1.45 || m.oddEstimada > 1.85) && m.pernas.every((p) => Date.parse(p.hora) > Date.now()) && <div className="mt-2 space-y-1">
          <p className="text-xs text-muted-foreground">Esta múltipla foi montada antes da faixa de odd 1,45–1,85.</p>
          {progresso ? <p className="animate-pulse text-xs text-muted-foreground">Analisando… jogo {progresso.feitos} de {progresso.total}.</p> : <Button size="sm" onClick={() => void montar()}>Montar de novo (odd 1,45 a 1,85)</Button>}
          {erro && <p role="alert" className="text-xs text-destructive">{erro}</p>}
        </div>}
        <Button size="sm" variant="outline" className="mt-2" onClick={() => { cupom.adicionar(m.pernas.map((p) => ({ fixture_id: Number(p.eventoId), jogo: p.jogo, mercado: `${p.jogador} · ${p.nome}`, probabilidade: p.prob }))); void navegar({ to: "/apostas", search: { esporte: "nba" } }); }}>Levar para o cupom e registrar</Button>
      </>
      : abertos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogo desta data ainda por começar.</p>
      : progresso ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Analisando os jogadores… jogo {progresso.feitos} de {progresso.total}. Na primeira vez pode levar um minuto.</p>
      : <div className="mt-3 space-y-2">
        <Button onClick={() => void montar()}>Montar múltipla do dia</Button>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      </div>}
  </section>;
}
