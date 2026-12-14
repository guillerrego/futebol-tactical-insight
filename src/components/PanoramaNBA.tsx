import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { TextoPanorama } from "@/components/PanoramaPartida";
import { panoramaNBAIA } from "@/lib/panorama-nba.functions";
import type { JogoNBA } from "@/lib/nba";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** NBA "🧠 Panorama da partida (IA)": escolhe o jogo da data e a IA cruza todos os dados dele. */
export function PanoramaNBA({ jogos, data }: { jogos: JogoNBA[]; data: string }) {
  const { userId, carregando } = useContaApostas();
  const [escolhido, setEscolhido] = useState<string>("");
  const ler = useServerFn(panoramaNBAIA);
  const guardado = useQuery({ queryKey: ["panorama-nba", escolhido], queryFn: () => ler({ data: { eventoId: escolhido, data, gerar: false } }), enabled: !!escolhido && !!userId });
  const gerar = useMutation({ mutationFn: () => ler({ data: { eventoId: escolhido, data, gerar: true } }), onSuccess: () => void guardado.refetch() });
  const ordenados = [...jogos].sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora));
  const jogo = jogos.find((j) => j.id === escolhido);
  const resposta = gerar.data && "texto" in gerar.data ? gerar.data : guardado.data && "texto" in guardado.data ? guardado.data : null;
  const erro = gerar.data && "erro" in gerar.data ? gerar.data.erro : gerar.isError ? "Não foi possível gerar agora. Tente de novo." : "";
  return <section aria-label="Panorama da partida NBA" className="space-y-4">
    <p className="text-center text-sm text-muted-foreground">Escolha um jogo e a IA cruza todos os dados dele: calculadora (ritmo, ataque × defesa, desfalques), pontuação da temporada, confronto direto, linhas da 99play, jogadores e notas. <Link to="/panorama-estatisticas" search={{ esporte: "nba" }} className="text-accent underline">📊 Estatísticas →</Link></p>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para usar o panorama (ele usa crédito de IA).</p><EntrarApostas /></div>
      : <>
        <div className="rounded-xl border border-border bg-card p-4">
          <label className="block text-sm font-medium text-foreground">Partida
            <select value={escolhido} onChange={(e) => { setEscolhido(e.target.value); gerar.reset(); }} className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-2 text-sm">
              <option value="">{ordenados.length ? "Escolha a partida" : "Nenhum jogo nesta data"}</option>
              {ordenados.map((j) => <option key={j.id} value={j.id}>{hora(j.hora)} · {j.fora.nome} @ {j.casa.nome}{j.encerrado ? " (encerrado)" : ""}</option>)}
            </select>
          </label>
          {escolhido && <Button className="mt-3" disabled={gerar.isPending} onClick={() => gerar.mutate()}>{gerar.isPending ? "A IA está analisando… (até 1 minuto)" : resposta ? "🧠 Gerar de novo com os dados atuais" : "🧠 Gerar panorama completo"}</Button>}
          {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
        </div>
        {resposta && <div className="rounded-xl border-2 border-primary/50 bg-card p-4" aria-label="Panorama da IA">
          <h2 className="font-display text-2xl text-foreground">{jogo ? `${jogo.fora.nome} @ ${jogo.casa.nome}` : resposta.jogo}</h2>
          <p className="text-xs text-muted-foreground">{jogo ? `${hora(jogo.hora)} · ` : ""}gerado às {hora(resposta.geradoEm)}</p>
          <TextoPanorama texto={resposta.texto} />
          <p className="mt-4 text-[11px] text-muted-foreground">Panorama feito pela IA com os dados do app. É uma leitura, não uma certeza. Sem garantia de acerto.</p>
        </div>}
      </>}
  </section>;
}
