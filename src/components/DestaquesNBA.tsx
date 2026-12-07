import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TabelaPalpites } from "@/components/TabelaPalpites";
import { BotaoCupom } from "@/components/BotaoCupom";
import { destaquesJogadoresNBA } from "@/lib/nba.functions";
import { emLotes } from "@/lib/fonte-futebol";
import { melhoresDestaquesNBA, MINUTOS_DESTAQUE_NBA, type DestaqueNBA } from "@/lib/nba-destaques";
import { oddMinimaNBA } from "@/lib/nba-valor";
import { useCalibracao } from "@/lib/use-calibracao";
import type { JogoNBA } from "@/lib/nba";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
type Item = DestaqueNBA & { jogo: { id: string; nome: string; hora: string } };

/** Botão "Cruzamento dos jogadores": só as melhores oportunidades do dia, calculadas quando o usuário pede. */
export function DestaquesNBA({ jogos }: { jogos: JogoNBA[] }) {
  const [lista, setLista] = useState<Item[] | null>(null);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [erro, setErro] = useState("");
  const cal = useCalibracao();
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
    <p className="text-xs text-muted-foreground">Jogadores de {MINUTOS_DESTAQUE_NBA}+ minutos no mercado em que mais se destacam contra este adversário. No máximo 6 no dia.</p>
    {progresso ? <p className="mt-3 animate-pulse text-sm text-muted-foreground">Cruzando os jogadores… {progresso.feitos}/{progresso.total} jogos</p>
      : <Button className="mt-3" onClick={() => void calcular()}>{lista ? "Calcular de novo" : "Ver melhores oportunidades"}</Button>}
    {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    {lista && (lista.length === 0
      ? <p className="mt-3 text-sm text-muted-foreground">Nenhum jogador passou em todos os filtros hoje. Melhor não forçar.</p>
      : <TabelaPalpites linhas={lista.map((d) => ({
          chave: `${d.jogo.id}-${d.jogadorId}`, palpite: <>{d.jogador} · {d.nome}</>, sub: `${d.jogo.nome} · ${hora(d.jogo.hora)}`, chance: d.prob,
          oddTexto: `≥ ${oddMinimaNBA(cal.corrigir("nbaJogadores", d.prob)).toFixed(2).replace(".", ",")}`,
          acoes: <BotaoCupom sel={{ fixture_id: Number(d.jogo.id), jogo: d.jogo.nome, mercado: `${d.jogador} · ${d.nome}`, probabilidade: d.prob }} />,
          detalhes: <p className="flex flex-wrap gap-1">{d.motivos.map((m) => <span key={m} className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-foreground">{m}</span>)}</p>,
        }))} />)}
    {lista && lista.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Sem odds da casa para jogadores: confira a linha na 99play. Sem garantia de acerto.</p>}
  </section>;
}
