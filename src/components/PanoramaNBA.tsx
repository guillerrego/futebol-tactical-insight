import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { TextoPanorama } from "@/components/PanoramaPartida";
import { Top8Panoramas } from "@/components/Top8Panoramas";
import { PanoramasFeitos } from "@/components/PanoramasFeitos";
import { useQueryClient } from "@tanstack/react-query";
import { panoramaNBAIA } from "@/lib/panorama-nba.functions";
import { jogosNBA } from "@/lib/nba.functions";
import { Input } from "@/components/ui/input";
import type { JogoNBA } from "@/lib/nba";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** NBA "🧠 Panorama da partida (IA)": escolhe o jogo da data e a IA cruza todos os dados dele. */
export function PanoramaNBA({ jogos, data }: { jogos: JogoNBA[]; data: string }) {
  const { userId, carregando } = useContaApostas();
  const [escolhido, setEscolhido] = useState<string>("");
  const queryClient = useQueryClient();
  const ler = useServerFn(panoramaNBAIA);
  const guardado = useQuery({ queryKey: ["panorama-nba", escolhido], queryFn: () => ler({ data: { eventoId: escolhido, data, gerar: false } }), enabled: !!escolhido && !!userId });
  const gerar = useMutation({ mutationFn: () => ler({ data: { eventoId: escolhido, data, gerar: true } }), onSuccess: () => { void guardado.refetch(); void queryClient.invalidateQueries({ queryKey: ["panorama", "historico", "nba"] }); } });
  const ordenados = [...jogos].sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora));
  const jogo = jogos.find((j) => j.id === escolhido);
  const resposta = gerar.data && "texto" in gerar.data ? gerar.data : guardado.data && "texto" in guardado.data ? guardado.data : null;
  const erro = gerar.data && "erro" in gerar.data ? gerar.data.erro : gerar.isError ? "Não foi possível gerar agora. Tente de novo." : "";
  return <section aria-label="Panorama da partida NBA" className="space-y-4">
    <p className="text-center text-xs text-muted-foreground">A IA usa a calculadora (ritmo, ataque × defesa, desfalques), pontuação da temporada, confronto direto, linhas da 99play, jogadores e notas.</p>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para usar o panorama (ele usa crédito de IA).</p><EntrarApostas /></div>
      : <>
        <div className="rounded-xl border border-border bg-card p-4">
          <label className="block text-sm font-medium text-foreground">Partida
            <select value={escolhido} onChange={(e) => { setEscolhido(e.target.value); gerar.reset(); }} className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-2 text-sm">
              <option value="">{ordenados.length ? "Escolha a partida" : "Nenhum jogo nesta data"}</option>
              {ordenados.map((j) => <option key={j.id} value={j.id}>{hora(j.hora)} · {j.fora.nome} @ {j.casa.nome}{j.encerrado ? " (encerrado)" : ""}</option>)}
            </select>
            <p className="mt-1 text-xs text-muted-foreground">🤖 O app gera sozinho o panorama de cada jogo entre 3 horas e 30 minutos antes do início; é só escolher o jogo para ver.</p>
          </label>
          {escolhido && <Button className="mt-3" disabled={gerar.isPending} onClick={() => gerar.mutate()}>{gerar.isPending ? "A IA está analisando… (até 1 minuto)" : resposta ? "🧠 Gerar de novo com os dados atuais" : "🧠 Gerar panorama completo"}</Button>}
          {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
        </div>
        {resposta && <div className="rounded-xl border-2 border-primary/50 bg-card p-4" aria-label="Panorama da IA">
          <h2 className="font-display text-2xl text-foreground">{jogo ? `${jogo.fora.nome} @ ${jogo.casa.nome}` : resposta.jogo}</h2>
          <p className="text-xs text-muted-foreground">{jogo ? `${hora(jogo.hora)} · ` : ""}gerado às {hora(resposta.geradoEm)}</p>
          {"multipla" in resposta && resposta.multipla && <div className="mt-3 rounded-lg border-2 border-primary bg-primary/10 p-3">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">Múltipla do panorama · odd {String(resposta.multipla.odd.toFixed(2)).replace(".", ",")} · chance de acertar tudo {String(resposta.multipla.chance).replace(".", ",")}%</p>
            <ul className="mt-1 space-y-0.5 text-sm text-foreground">{resposta.multipla.pernas.map((p) => <li key={p.mercado}>• <strong>{p.mercado}</strong> <span className="text-xs text-muted-foreground">· {String(p.chance).replace(".", ",")}% · odd {p.odd.toFixed(2).replace(".", ",")}{p.oddEstimada ? " (estimada)" : ""}</span></li>)}</ul>
            <p className="mt-1 text-[11px] text-muted-foreground">Os 3 palpites juntos com odd total entre 1,85 e 2,00, na combinação de maior chance. Odd de jogador é estimada: confira na 99play. As pernas são do mesmo jogo, então podem andar juntas.</p>
          </div>}
          {"multipla" in resposta && !resposta.multipla && resposta.palpites && <p className="mt-3 text-xs text-muted-foreground">Não houve combinação de 3 palpites com odd total entre 1,85 e 2,00 neste jogo.</p>}
          <TextoPanorama texto={resposta.texto} />
          <p className="mt-4 text-[11px] text-muted-foreground">Panorama feito pela IA com os dados do app. É uma leitura, não uma certeza. Sem garantia de acerto.</p>
        </div>}
        <PanoramasFeitos esporte="nba" data={data} onAbrir={(fx) => { setEscolhido(String(fx)); gerar.reset(); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
        <Top8Panoramas esporte="nba" />
      </>}
  </section>;
}

/** Panorama da NBA com a escolha de data (aba "Certeiras e Panorama"). */
export function PanoramaNBAComData() {
  const [data, setData] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }));
  const q = useQuery({ queryKey: ["nba", "ultimos15", data], queryFn: () => jogosNBA({ data: { data } }), refetchInterval: 60_000 });
  return <div className="space-y-4">
    <div className="mx-auto w-48"><Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} /></div>
    {q.isLoading ? <p className="text-center text-muted-foreground">Carregando jogos…</p>
      : q.isError ? <p className="text-center text-destructive">Não foi possível carregar os jogos da NBA.</p>
      : <PanoramaNBA jogos={q.data ?? []} data={data} />}
  </div>;
}
