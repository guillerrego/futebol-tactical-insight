import { SeloVelvet, SeloVelvetJogador, useOddsVelvet } from "@/components/OddVelvet";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { useNavigate } from "@tanstack/react-router";
import { useCupom } from "@/lib/cupom";
import { Prob } from "@/components/Prob";
import { combinadaNBA } from "@/lib/nba-combinada.functions";
import { jogadoresNBA } from "@/lib/nba.functions";
import { emLotes } from "@/lib/fonte-futebol";
import type { JogoNBA } from "@/lib/nba";
import type { MultiplaCombinadaNBA } from "@/lib/nba-combinada";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

/** Múltipla combinada: em cada jogo, jogador + pontos do time dele ou do total, com chance conjunta real. */
export function CombinadaNBA({ jogos, data }: { jogos: JogoNBA[]; data: string }) {
  const { userId, carregando } = useContaApostas();
  const queryClient = useQueryClient();
  const cupom = useCupom();
  const navegar = useNavigate();
  const pedir = useServerFn(combinadaNBA);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [erro, setErro] = useState("");
  const guardada = useQuery({ queryKey: ["nba", "combinada", data, userId], queryFn: () => pedir({ data: { data, somenteGuardada: true } }), enabled: !!userId });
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
      const r = await pedir({ data: { data } });
      if ("erro" in r) setErro(r.erro);
      else queryClient.setQueryData(["nba", "combinada", data, userId], r);
    } catch { setErro("Não foi possível montar a múltipla combinada agora. Tente de novo."); }
    finally { setProgresso(null); }
  }

  const r = guardada.data;
  const m: MultiplaCombinadaNBA | null = r && "multipla" in r ? r.multipla : null;
  const alt = useOddsVelvet((m?.pares ?? []).flatMap((par) => par.pernas.map((x) => ({ esporte: "nba", jogo: par.jogo, mercado: x.nome, fixture: par.eventoId }))));
  return <section className="mb-6 rounded-xl border-2 border-accent bg-accent/10 p-4" aria-label="Múltipla combinada">
    <h2 className="font-semibold text-foreground">Múltipla combinada · jogador + pontos</h2>
    <p className="text-xs text-muted-foreground">Em cada jogo, um dos melhores jogadores (os 6 de maior chance, 80% ou mais) junto com "mais de" ou "menos de" pontos do time dele ou do total. A chance dos pontos vem da calculadora (ritmo, ataque contra defesa e desfalques) e precisa ser de 70%+; a chance do par junta as duas com o quanto elas costumam bater juntas na temporada. Odds de pontos da 99play; odd de jogador estimada.</p>
    {carregando ? <p className="mt-2 text-sm text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mt-3 space-y-2"><p className="text-sm text-muted-foreground">Entre na sua conta para usar as linhas da 99play.</p><EntrarApostas /></div>
      : guardada.isLoading ? <p className="mt-2 text-sm text-muted-foreground">Conferindo a múltipla combinada do dia…</p>
      : m ? <>
        <div className="mt-3 space-y-3">{m.pares.map((p) => <div key={p.eventoId} className="rounded-lg border border-border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{p.jogo} · {hora(p.hora)}</span>
            <span>Os dois juntos: <strong className="text-foreground"><Prob prob={p.conjunta} /></strong> (separados seria {p.independente.toFixed(0)}%)</span>
          </div>
          <ul className="mt-2 space-y-1 text-sm">{p.pernas.map((x) => <li key={x.nome} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-foreground">{x.nome}</span>
            <span className="text-xs text-muted-foreground"><Prob prob={x.prob} /> · odd {odd(x.odd)}{x.tipo === "jogador" && x.oddVelvet ? " (Velvet)" : x.oddEstimada ? " (estimada)" : " (99play)"} {x.tipo === "jogador" ? <SeloVelvetJogador chance={x.prob} velvet={alt({ esporte: "nba", jogo: p.jogo, mercado: x.nome })} /> : <SeloVelvet odd99={x.odd} velvet={alt({ esporte: "nba", jogo: p.jogo, mercado: x.nome })} />}</span>
          </li>)}</ul>
        </div>)}</div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
          <span className="text-foreground">Chance de bater tudo: <strong><Prob prob={m.chance} /></strong> <span className="text-xs text-muted-foreground">(sem a correlação seria {m.chanceIndependente.toFixed(1).replace(".", ",")}%)</span></span>
          <span className="text-foreground">Odd das pernas multiplicadas: <strong>{odd(m.odd)}</strong></span>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Pernas do mesmo jogo combinadas no "Criar Aposta" costumam pagar menos que a soma das odds, porque a casa também desconta a correlação. Confira a odd final na 99play. Sem garantia de acerto.</p>
        <Button size="sm" variant="outline" className="mt-2" onClick={() => { cupom.adicionar(m.pares.flatMap((par) => par.pernas.map((x) => ({ fixture_id: Number(par.eventoId), jogo: par.jogo, mercado: x.nome, probabilidade: x.prob })))); void navegar({ to: "/apostas", search: { esporte: "nba" } }); }}>Levar para o cupom e registrar</Button>
      </>
      : abertos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogo desta data ainda por começar.</p>
      : progresso ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Analisando jogadores e pontos… jogo {progresso.feitos} de {progresso.total}.</p>
      : <div className="mt-3 space-y-2">
        <Button onClick={() => void montar()}>Montar múltipla combinada</Button>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      </div>}
  </section>;
}
