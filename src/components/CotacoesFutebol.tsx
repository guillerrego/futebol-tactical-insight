import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { TabelaPalpites } from "@/components/TabelaPalpites";
import { useCupom } from "@/lib/cupom";
import { cotacoesDupla, cotacoesSimples, ODD_MAX_COTACAO, ODD_MIN_COTACAO, PROB_MIN_COTACAO } from "@/lib/cotacoes";
import type { OportunidadeEV } from "@/lib/odds-99play";

const odd = (n: number) => n.toFixed(2).replace(".", ",");
const faixa = `${odd(ODD_MIN_COTACAO)} a ${odd(ODD_MAX_COTACAO)}`;
const sel = (o: OportunidadeEV) => ({ fixture_id: o.id, jogo: o.jogo, mercado: o.resultado, probabilidade: o.prob });

/** Cotações de 1,45 a 1,65 com chance alta: aposta num jogo só e dupla com dois jogos (odds reais da 99play). */
export function CotacoesFutebol({ candidatos, carregando }: { candidatos: OportunidadeEV[]; carregando: boolean }) {
  const cupom = useCupom();
  const navegar = useNavigate();
  const simples = cotacoesSimples(candidatos, 1);
  const duplas = cotacoesDupla(candidatos, 1);
  return <section aria-label="Cotações de 1,45 a 1,65" className="mb-6 rounded-2xl border-2 border-accent bg-accent/10 p-4">
    <h2 className="font-display text-xl uppercase">Cotações {faixa}</h2>
    <p className="text-xs text-muted-foreground">A melhor do dia de cada tipo · chance de {PROB_MIN_COTACAO}%+ em cada seleção · odds da 99play.</p>
    {carregando ? <p className="mt-2 text-sm text-muted-foreground">Lendo odds da 99play…</p> : <>
      <h3 className="mt-4 text-sm font-semibold text-foreground">A melhor do dia · jogo único</h3>
      {simples.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Nenhum mercado com odd de {faixa} e chance alta nesta data.</p>
        : <TabelaPalpites linhas={simples.map((o) => ({ chave: `${o.id}-${o.resultado}`, palpite: o.resultado, sub: o.jogo, chance: o.prob, odd: o.odd, ev: o.ev, acoes: <BotaoCupom sel={sel(o)} /> }))} />}
      <h3 className="mt-4 text-sm font-semibold text-foreground">A melhor do dia · dupla com dois jogos</h3>
      {duplas.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Nenhuma dupla de jogos diferentes chega a odd {faixa} com chance alta nas duas seleções.</p>
        : <div className="mt-1 space-y-3">{duplas.map((d) => <div key={d.pernas.map((p) => `${p.id}-${p.resultado}`).join("|")} className="rounded-lg border border-border bg-card p-3 text-sm">
          <TabelaPalpites linhas={d.pernas.map((p) => ({ chave: `${p.id}-${p.resultado}`, palpite: p.resultado, sub: p.jogo, chance: p.prob, odd: p.odd, ev: p.ev }))} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
            <span>Odd da dupla: <strong>{odd(d.odd)}</strong> · chance das duas: <strong><Prob prob={d.prob} /></strong></span>
            <Button size="sm" variant="outline" onClick={() => { cupom.adicionar(d.pernas.map(sel)); void navegar({ to: "/apostas", search: { esporte: "futebol" } }); }}>Levar para o cupom e registrar</Button>
          </div>
        </div>)}</div>}
    </>}
  </section>;
}
