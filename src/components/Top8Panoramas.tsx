import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { top8Panoramas } from "@/lib/panorama-top.functions";
import { linkEvento99 } from "@/lib/odds-99play";
import { SeloVelvet, useOddsVelvet } from "@/components/OddVelvet";

const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const num = (n: number) => String(n).replace(".", ",");

/** "🏆 As 8 mais favoráveis dos panoramas de hoje": a IA escolhe entre os palpites de todos os panoramas do dia. */
export function Top8Panoramas({ esporte = "futebol" }: { esporte?: "futebol" | "nba" }) {
  const data = hoje();
  const nomeEsporte = esporte === "nba" ? "🏀 NBA" : "⚽ Futebol";
  const ler = useServerFn(top8Panoramas);
  const guardado = useQuery({ queryKey: ["top8", esporte, data], queryFn: () => ler({ data: { data, gerar: false, esporte } }) });
  const gerar = useMutation({ mutationFn: () => ler({ data: { data, gerar: true, esporte } }), onSuccess: () => void guardado.refetch() });
  const r = gerar.data && "itens" in gerar.data ? gerar.data : guardado.data && "itens" in guardado.data ? guardado.data : null;
  const velvet = useOddsVelvet(r?.itens ?? []);
  const erro = gerar.data && "erro" in gerar.data ? gerar.data.erro : gerar.isError ? "Não foi possível escolher agora. Tente de novo." : "";
  return <section className="mt-6 rounded-xl border-2 border-accent/60 bg-card p-4" aria-label="As 8 mais favoráveis dos panoramas">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold text-foreground">🏆 As 8 mais favoráveis dos panoramas de hoje · {nomeEsporte}</h2>
      <Link to="/top8-estatisticas" search={esporte === "nba" ? { esporte: "nba" } : {}} className="text-sm text-accent underline">📊 Estatísticas →</Link></div>
    <p className="text-xs text-muted-foreground">Depois de gerar os panoramas dos jogos {esporte === "nba" ? "da NBA" : "de futebol"}, a IA olha todos os palpites deles e escolhe os 8 mais favoráveis, pesando o que mais está acertando de verdade em cada tipo de mercado (panoramas, Certeiras e Melhores mercados). Só jogos que ainda não começaram.</p>
    <Button className="mt-3" disabled={gerar.isPending} onClick={() => gerar.mutate()}>{gerar.isPending ? "A IA está escolhendo… (até 1 minuto)" : r ? "Escolher de novo com os panoramas atuais" : "🏆 Escolher as 8 mais favoráveis"}</Button>
    {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    {r && <>
      {r.resumo && <p className="mt-3 text-sm text-foreground">{r.resumo}</p>}
      <ol className="mt-3 space-y-2">{r.itens.map((x, i) => <li key={`${x.esporte}-${x.fixture}-${x.mercado}`} className="rounded-lg border border-border p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-foreground"><span className="text-xs text-muted-foreground">{i + 1}º {x.esporte === "nba" ? "🏀" : "⚽"}</span> <strong>{x.mercado}</strong>
              {x.confianca === "alta" && <span className="ml-1 rounded bg-primary/20 px-1.5 py-0.5 text-[11px] font-semibold text-primary">confiança alta</span>}</p>
            <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}{x.odd ? ` · odd ${x.odd.toFixed(2).replace(".", ",")}${x.oddEstimada ? " (estimada)" : ""}` : ""}{x.odd && !x.oddEstimada ? <> <SeloVelvet odd99={x.odd} velvet={velvet(x)} /></> : null}</p>
            <p className="text-xs text-muted-foreground">{x.tipo}{x.desempenhoTipo ? ` · acerta ${num(x.desempenhoTipo.acerto)}% prometendo ${num(x.desempenhoTipo.chanceMedia)}% (${x.desempenhoTipo.resolvidos} conferidos${x.desempenhoTipo.roi !== null ? `, ROI ${x.desempenhoTipo.roi > 0 ? "+" : ""}${num(x.desempenhoTipo.roi)}%` : ""})` : " · ainda sem histórico"}</p>
            {x.motivo && <p className="mt-1 text-sm text-foreground">{x.motivo}</p>}
          </div>
          <span className="flex items-center gap-2"><Prob prob={Math.round(x.chance)} />
            <BotaoCupom sel={{ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }} className="h-8" />
            <a href={x.evento99 ? linkEvento99(x.evento99) : "https://99play.io/sports"} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a></span>
        </div>
      </li>)}</ol>
      <p className="mt-2 text-[11px] text-muted-foreground">Escolhidas entre {r.candidatos} palpites dos panoramas às {hora(r.geradoEm)}. Confira as odds na 99play. Sem garantia de acerto.</p>
    </>}
  </section>;
}
