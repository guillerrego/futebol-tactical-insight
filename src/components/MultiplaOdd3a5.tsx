import { SeloVelvet, SeloVelvetJogador, useOddsVelvet } from "@/components/OddVelvet";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { multiplaOdd3a5 } from "@/lib/palpites-dia.functions";
import { linkEvento99 } from "@/lib/odds-99play";
import { useCupom } from "@/lib/cupom";

const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

/** Futebol "Múltipla odd 3 a 5": palpites de todos os lugares do app, odd total entre 3,00 e 5,00, maior chance. */
export function MultiplaOdd3a5({ data }: { data: string }) {
  const { userId } = useContaApostas();
  const montar = useServerFn(multiplaOdd3a5);
  const m = useMutation({ mutationFn: () => montar({ data: { data } }) });
  const cupom = useCupom();
  const navegar = useNavigate();
  const r = m.data && "multipla" in m.data && m.data.multipla ? { multipla: m.data.multipla, candidatos: m.data.candidatos } : null;
  const alt = useOddsVelvet((r?.multipla.pernas ?? []).map((x) => ({ esporte: "futebol", jogo: x.jogo, hora: x.hora, mercado: x.mercado, fixture: x.fixture })));
  return <section className="mb-6 rounded-xl border-2 border-accent/50 bg-card p-4" aria-label="Múltipla odd 3 a 5">
    <h2 className="font-semibold text-foreground">🎯 Múltipla odd 3 a 5</h2>
    <p className="text-xs text-muted-foreground">Junta os palpites de todos os lugares do app (mercados do jogo, lista EV+, Cotações, Certeiras e Odds 1,80–2,20, com escanteios pelo campeonato), só os com valor (EV+) e chance de 55% ou mais, e monta a múltipla de odd total entre 3,00 e 5,00 com a maior chance de acertar tudo, um palpite por jogo.</p>
    {!userId ? <div className="mt-3"><EntrarApostas /></div> : <>
      <Button className="mt-3" size="sm" disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending ? "Montando… (pode levar alguns segundos)" : r ? "Montar de novo" : "Montar a múltipla"}</Button>
      {m.isError && <p role="alert" className="mt-2 text-sm text-destructive">Não foi possível montar agora. Tente de novo.</p>}
      {m.data && "erro" in m.data && <p className="mt-2 text-sm text-muted-foreground">{m.data.erro}</p>}
      {r && <div className="mt-3 rounded-lg border border-border p-3">
        <p className="text-sm text-foreground">{r.multipla.pernas.length} pernas · odd <strong className="text-primary">{odd(r.multipla.odd)}</strong> · chance de acertar tudo <Prob prob={r.multipla.chance} /></p>
        <ul className="mt-2 divide-y divide-border">{r.multipla.pernas.map((x) => <li key={`${x.fixture}-${x.mercado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0">
            <p className="text-foreground"><strong>{x.mercado}</strong> <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{x.origem}</span></p>
            <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)} · odd {odd(x.odd)} <SeloVelvet odd99={x.odd} velvet={alt({ esporte: "futebol", jogo: x.jogo, mercado: x.mercado })} /> · EV {x.ev > 0 ? "+" : ""}{x.ev}%</p>
            {x.detalhe && <p className="text-[11px] text-muted-foreground">{x.detalhe}</p>}
          </div>
          <span className="flex items-center gap-2"><Prob prob={Math.round(x.chance)} />{x.evento99 && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a>}</span>
        </li>)}</ul>
        <Button size="sm" variant="outline" className="mt-2" onClick={() => { cupom.adicionar(r.multipla.pernas.map((x) => ({ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }))); void navegar({ to: "/apostas", search: { esporte: "futebol" } }); }}>Levar para o cupom</Button>
        <p className="mt-2 text-[11px] text-muted-foreground">Escolhida entre {r.candidatos} palpites com valor. Com odd 3 a 5, a chance de acertar tudo fica perto de 20% a 30%: vai errar mais do que acertar, o lucro vem quando acerta. Confira as odds na 99play antes de apostar.</p>
      </div>}
    </>}
  </section>;
}
