import { useState } from "react";
import { Button } from "@/components/ui/button";
import { BotaoCupom } from "@/components/BotaoCupom";
import { Prob } from "@/components/Prob";
import { destaquesJogadoresNBA } from "@/lib/nba.functions";
import { emLotes } from "@/lib/fonte-futebol";
import { melhoresDestaquesNBA, MINUTOS_DESTAQUE_NBA, type DestaqueNBA } from "@/lib/nba-destaques";
import { oddMinimaNBA } from "@/lib/nba-valor";
import { useCalibracao } from "@/lib/use-calibracao";
import { GraficoPalitos } from "@/components/GraficoPalitos";
import { SeloVelvetJogador, useOddsVelvet } from "@/components/OddVelvet";
import type { JogoNBA } from "@/lib/nba";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const num = (n: number) => String(n).replace(".", ",");
/** 20+ muito boa, abaixo de 10 fraca (mesmas cores da seção ⭐ Nota dos jogadores). */
const corNota = (n: number) => (n >= 20 ? "text-primary" : n < 10 ? "text-amber-500" : "text-foreground");
type Item = DestaqueNBA & { jogo: { id: string; nome: string; hora: string } };

/** Botão "Cruzamento dos jogadores": só as melhores oportunidades do dia, calculadas quando o usuário pede. */
export function DestaquesNBA({ jogos }: { jogos: JogoNBA[] }) {
  const [lista, setLista] = useState<Item[] | null>(null);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [erro, setErro] = useState("");
  const cal = useCalibracao();
  const velvet = useOddsVelvet((lista ?? []).map((d) => ({ esporte: "nba", jogo: d.jogo.nome, hora: d.jogo.hora, mercado: `${d.jogador} · ${d.nome}`, fixture: d.jogo.id })));
  const abertos = jogos.filter((j) => j.casa.id && j.fora.id && !j.encerrado && j.casa.placar === undefined && Date.parse(j.hora) > Date.now());

  async function calcular() {
    setErro(""); setLista(null);
    setProgresso({ feitos: 0, total: abertos.length });
    let feitos = 0, falhas = 0;
    const porJogo = await emLotes(abertos, 2, async (j) => {
      const r = await destaquesJogadoresNBA({ data: { eventoId: j.id, hora: j.hora, casaId: j.casa.id ?? "", casa: j.casa.nome, foraId: j.fora.id ?? "", fora: j.fora.nome } }).catch(() => null);
      setProgresso({ feitos: ++feitos, total: abertos.length });
      if (!r || "erro" in r) { falhas++; return { jogo: { id: j.id, nome: `${j.fora.nome} @ ${j.casa.nome}`, hora: j.hora }, destaques: [] as DestaqueNBA[] }; }
      return { jogo: { id: j.id, nome: `${j.fora.nome} @ ${j.casa.nome}`, hora: j.hora }, destaques: r.destaques };
    });
    setProgresso(null);
    if (falhas === abertos.length) { setErro("Não foi possível ler os jogadores agora. Tente de novo."); return; }
    setLista(melhoresDestaquesNBA(porJogo));
  }

  if (!abertos.length) return null;
  return <section className="mb-6 rounded-xl border border-accent/60 bg-accent/5 p-4" aria-label="Cruzamento dos jogadores">
    <h2 className="font-semibold text-foreground">Cruzamento dos jogadores · melhores oportunidades</h2>
    <p className="text-xs text-muted-foreground">Cruza quem joga mais minutos ({MINUTOS_DESTAQUE_NBA}+ por jogo), o mercado em que cada jogador mais se destaca e o que o adversário cede. Ficam de fora: quem está voltando de lesão ou ausência, quem não jogou o último jogo, minutos em queda, dúvida no boletim, jogo seguido e risco de lavada. No máximo 2 por jogo, 6 no dia. Embaixo de cada um, a nota de cada partida (Game Score: ~10 jogo médio, 20 muito bom).</p>
    {progresso ? <p className="mt-3 animate-pulse text-sm text-muted-foreground">Cruzando os jogadores… {progresso.feitos}/{progresso.total} jogos</p>
      : <Button className="mt-3" onClick={() => void calcular()}>{lista ? "Calcular de novo" : "Ver melhores oportunidades"}</Button>}
    {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    {lista && (lista.length === 0
      ? <p className="mt-3 text-sm text-muted-foreground">Nenhum jogador passou em todos os filtros hoje. Melhor não forçar.</p>
      : <ol className="mt-3 divide-y divide-border">{lista.map((d, i) => <li key={`${d.jogo.id}-${d.jogadorId}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <div className="min-w-0">
            <p className="text-foreground"><span className="mr-1 text-muted-foreground">{i + 1}.</span><strong>{d.jogador}</strong> · {d.nome}</p>
            <p className="text-xs text-muted-foreground">{d.time} · {d.jogo.nome} · {hora(d.jogo.hora)}</p>
            {d.grafico?.length ? <GraficoPalitos jogos={d.grafico} linha={d.linha} rotulo={`bateu ${d.nome} nos últimos ${d.grafico.length}`} /> : null}
            <p className="mt-1 flex flex-wrap gap-1">{d.motivos.map((m) => <span key={m} className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-foreground">{m}</span>)}</p>
            {d.notas && <p className="mt-1 text-xs text-muted-foreground">⭐ Notas por partida (últimos {d.notas.ultimas.length}, do mais recente):{d.notas.ultimas.map((n, k) => <strong key={k} className={`ml-1 ${corNota(n)}`}>{num(n)}</strong>)}
              <span className="ml-1">· média {num(d.notas.media5)} × temporada {num(d.notas.temporada)}{d.notas.tendencia === "alta" ? " 📈 em alta" : d.notas.tendencia === "baixa" ? " 📉 em baixa" : ""}</span></p>}
          </div>
          <span className="flex items-center gap-2">
            <span className="flex flex-col items-end"><Prob prob={d.prob} /><span className="text-[11px] text-muted-foreground">vale com odd ≥ {oddMinimaNBA(cal.corrigir("nbaJogadores", d.prob)).toFixed(2).replace(".", ",")}</span>{cal.corrigir("nbaJogadores", d.prob) < d.prob - 0.9 && <span className="text-[11px] text-amber-200">real ~{Math.round(cal.corrigir("nbaJogadores", d.prob))}%</span>}<SeloVelvetJogador chance={cal.corrigir("nbaJogadores", d.prob)} velvet={velvet({ esporte: "nba", jogo: d.jogo.nome, mercado: `${d.jogador} · ${d.nome}` })} /></span>
            <BotaoCupom sel={{ fixture_id: Number(d.jogo.id), jogo: d.jogo.nome, mercado: `${d.jogador} · ${d.nome}`, probabilidade: d.prob }} />
          </span>
        </li>)}</ol>)}
    {lista && lista.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Sem odds da casa para jogadores: confira a linha na 99play. Sem garantia de acerto.</p>}
  </section>;
}
