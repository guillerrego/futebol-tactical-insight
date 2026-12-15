import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { panoramaPartidaIA } from "@/lib/panorama-futebol.functions";
import { PanoramasFeitos } from "@/components/PanoramasFeitos";
import { useQueryClient } from "@tanstack/react-query";

/** "🧠 Panorama da partida": escolhe data e jogo de futebol e a IA cruza todos os dados (página /panorama e aba das Certeiras). */
type JogoLista = { id: number; hora: string; liga: string; casa: string; fora: string; status: string };
type ListaJogos = { jogos?: JogoLista[]; erro?: string; aviso?: string };
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Mostra o texto da IA: linhas "## " viram títulos, "- " viram itens, "**x**" vira negrito. */
export function TextoPanorama({ texto }: { texto: string }) {
  const negrito = (t: string) => t.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p));
  return <div className="space-y-2">{texto.split("\n").filter((l) => l.trim()).map((l, i) => {
    const t = l.trim();
    if (t.startsWith("#")) return <h3 key={i} className="mt-4 border-b border-border pb-1 font-semibold text-primary">{t.replace(/^#+\s*/, "")}</h3>;
    if (/^[-•*]\s/.test(t)) return <p key={i} className="pl-4 text-sm text-foreground before:-ml-3 before:mr-1.5 before:content-['•']">{negrito(t.replace(/^[-•*]\s/, ""))}</p>;
    return <p key={i} className="text-sm leading-relaxed text-foreground">{negrito(t)}</p>;
  })}</div>;
}

export function PanoramaPartida({ inicial }: { inicial?: number }) {
  const [data, setData] = useState(hoje);
  const [escolhido, setEscolhido] = useState<number | undefined>(inicial);
  const queryClient = useQueryClient();
  const guardados = useQuery({
    queryKey: ["jogos-guardados", data],
    queryFn: async ({ signal }) => {
      const r = await fetch(`/api/jogos?data=${data}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
      if (!r.ok) throw new Error("Não foi possível carregar os jogos guardados.");
      const j = await r.json() as ListaJogos;
      if (j.erro) throw new Error(j.erro);
      return j;
    },
    staleTime: 30_000,
    retry: 0,
  });
  const jogos = useQuery({
    queryKey: ["panorama-jogos", data],
    queryFn: async ({ signal }) => {
      const { supabase } = await import("@/integrations/supabase/client");
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const r = await fetch(`/api/jogos?data=${data}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
      if (!r.ok) throw new Error("Não foi possível atualizar os jogos.");
      const j = await r.json() as ListaJogos;
      if (j.erro) throw new Error(j.erro);
      return j;
    },
    staleTime: 5 * 60_000,
    retry: 0,
  });
  const lista = [...(jogos.data?.jogos ?? guardados.data?.jogos ?? [])].sort((a, b) => a.hora.localeCompare(b.hora) || a.casa.localeCompare(b.casa));
  const carregandoJogos = !lista.length && (jogos.isPending || guardados.isPending);
  const ler = useServerFn(panoramaPartidaIA);
  const guardado = useQuery({ queryKey: ["panorama", escolhido], queryFn: () => ler({ data: { fixture: escolhido!, gerar: false } }), enabled: !!escolhido });
  const gerar = useMutation({ mutationFn: () => ler({ data: { fixture: escolhido!, gerar: true } }), onSuccess: () => { void guardado.refetch(); void queryClient.invalidateQueries({ queryKey: ["panorama", "historico", "futebol"] }); } });
  const jogo = lista.find((j) => j.id === escolhido);
  const resposta = gerar.data && "texto" in gerar.data ? gerar.data : guardado.data && "texto" in guardado.data ? guardado.data : null;
  const erro = gerar.data && "erro" in gerar.data ? gerar.data.erro : gerar.isError ? "Não foi possível gerar agora. Tente de novo." : "";
  return <div className="space-y-4">
    <section className="rounded-xl border border-border bg-card p-4">
      <label className="block text-sm font-medium text-foreground">Data
        <input type="date" value={data} onChange={(e) => { setData(e.target.value); setEscolhido(undefined); }} className="ml-2 rounded-md border border-border bg-background px-2 py-1 text-sm" />
      </label>
      <label htmlFor="panorama-partida" className="mt-3 block text-sm font-medium text-foreground">Partida</label>
        <select id="panorama-partida" value={escolhido ?? ""} onChange={(e) => { setEscolhido(Number(e.target.value) || undefined); gerar.reset(); }} className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-2 text-sm">
          <option value="">{carregandoJogos ? "Carregando os jogos…" : lista.length ? "Escolha a partida" : jogos.isError || guardados.isError ? "Não foi possível carregar os jogos" : "Nenhum jogo nesta data"}</option>
          {lista.map((j) => <option key={j.id} value={j.id}>{hora(j.hora)} · {j.casa} × {j.fora} ({j.liga})</option>)}
        </select>
      {lista.length > 0 && jogos.isFetching && <p role="status" className="mt-2 text-xs text-muted-foreground">Mostrando jogos guardados enquanto a fonte é atualizada…</p>}
      {(jogos.isError || (!lista.length && guardados.isError)) && <div role="alert" className="mt-2 text-sm text-destructive">
        <p>{lista.length ? "Não foi possível atualizar a fonte. Os jogos guardados continuam disponíveis." : "Não foi possível carregar os jogos. Tente novamente."}</p>
        <Button variant="outline" size="sm" disabled={jogos.isFetching || guardados.isFetching} onClick={() => { void guardados.refetch(); void jogos.refetch(); }}>Tentar de novo</Button>
      </div>}
      {jogos.data?.aviso && <p className="mt-2 text-xs text-muted-foreground">{jogos.data.aviso}</p>}
      {escolhido && <Button className="mt-3" disabled={gerar.isPending} onClick={() => gerar.mutate()}>{gerar.isPending ? "A IA está analisando… (até 1 minuto)" : resposta ? "🧠 Gerar de novo com os dados atuais" : "🧠 Gerar panorama completo"}</Button>}
      {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    </section>
    {resposta && <section className="rounded-xl border-2 border-primary/50 bg-card p-4" aria-label="Panorama da IA">
      <h2 className="font-display text-2xl text-foreground">{jogo ? `${jogo.casa} × ${jogo.fora}` : resposta.jogo}</h2>
      <p className="text-xs text-muted-foreground">{jogo ? `${jogo.liga} · ${hora(jogo.hora)} · ` : ""}gerado às {hora(resposta.geradoEm)}</p>
      <TextoPanorama texto={resposta.texto} />
      <p className="mt-4 text-[11px] text-muted-foreground">Panorama feito pela IA com os dados do app (chances, gols esperados, últimos jogos, mando, confronto direto, desfalques, análise em pontos, escanteios e cartões). É uma leitura, não uma certeza. Sem garantia de acerto.</p>
    </section>}
    <PanoramasFeitos esporte="futebol" data={data} onAbrir={(fx) => { setEscolhido(fx); gerar.reset(); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
  </div>;
}

