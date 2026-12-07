import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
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
    <p className="text-xs text-muted-foreground">Odds reais da 99play · chance do app ajustada pela odd da casa, de pelo menos {PROB_MIN_COTACAO}% em cada seleção · jogos que ainda não começaram · só a de maior chance em cada tipo · sem garantia de retorno</p>
    {carregando ? <p className="mt-2 text-sm text-muted-foreground">Lendo odds da 99play…</p> : <>
      <h3 className="mt-4 text-sm font-semibold text-foreground">A melhor do dia · jogo único</h3>
      {simples.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Nenhum mercado com odd de {faixa} e chance alta nesta data.</p>
        : <ul className="mt-1 divide-y divide-border">{simples.map((o) => <li key={`${o.id}-${o.resultado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0"><p className="font-semibold text-foreground">{o.resultado}</p><p className="text-xs text-muted-foreground">{o.jogo}</p></div>
          <span className="flex flex-wrap items-center gap-2 text-xs"><Prob prob={o.prob} /><span>odd <strong className="text-foreground">{odd(o.odd)}</strong></span><BotaoCupom sel={sel(o)} /></span>
        </li>)}</ul>}
      <h3 className="mt-4 text-sm font-semibold text-foreground">A melhor do dia · dupla com dois jogos</h3>
      {duplas.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Nenhuma dupla de jogos diferentes chega a odd {faixa} com chance alta nas duas seleções.</p>
        : <div className="mt-1 space-y-3">{duplas.map((d) => <div key={d.pernas.map((p) => `${p.id}-${p.resultado}`).join("|")} className="rounded-lg border border-border bg-card p-3 text-sm">
          <ul className="space-y-1">{d.pernas.map((p) => <li key={`${p.id}-${p.resultado}`} className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-foreground">{p.resultado}</p><p className="text-xs text-muted-foreground">{p.jogo}</p></div>
            <span className="flex items-center gap-2 text-xs"><Prob prob={p.prob} /><span>odd {odd(p.odd)}</span></span>
          </li>)}</ul>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
            <span>Odd da dupla: <strong>{odd(d.odd)}</strong> · chance das duas: <strong><Prob prob={d.prob} /></strong></span>
            <Button size="sm" variant="outline" onClick={() => { cupom.adicionar(d.pernas.map(sel)); void navegar({ to: "/apostas", search: { esporte: "futebol" } }); }}>Levar para o cupom e registrar</Button>
          </div>
        </div>)}</div>}
      <p className="mt-3 text-xs text-muted-foreground">Na dupla, a odd é a das duas seleções multiplicadas; confira na 99play, que pode arredondar diferente.</p>
    </>}
  </section>;
}
