import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { panoramaPartidaIA } from "@/lib/panorama-futebol.functions";

export const Route = createFileRoute("/panorama")({
  validateSearch: (s: Record<string, unknown>): { jogo?: number } => (Number(s["jogo"]) > 0 ? { jogo: Number(s["jogo"]) } : {}),
  head: () => ({ meta: [{ title: "Panorama da partida — Craque IA" }, { name: "description", content: "A IA cruza todos os dados de uma partida de futebol e mostra um panorama completo do que pode acontecer." }] }),
  component: Pagina,
});

type JogoLista = { id: number; hora: string; liga: string; casa: string; fora: string; status: string };
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Mostra o texto da IA: linhas "## " viram títulos, "- " viram itens, "**x**" vira negrito. */
function Texto({ texto }: { texto: string }) {
  const negrito = (t: string) => t.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p));
  return <div className="space-y-2">{texto.split("\n").filter((l) => l.trim()).map((l, i) => {
    const t = l.trim();
    if (t.startsWith("#")) return <h3 key={i} className="mt-4 border-b border-border pb-1 font-semibold text-primary">{t.replace(/^#+\s*/, "")}</h3>;
    if (/^[-•*]\s/.test(t)) return <p key={i} className="pl-4 text-sm text-foreground before:-ml-3 before:mr-1.5 before:content-['•']">{negrito(t.replace(/^[-•*]\s/, ""))}</p>;
    return <p key={i} className="text-sm leading-relaxed text-foreground">{negrito(t)}</p>;
  })}</div>;
}

function Conteudo({ inicial }: { inicial?: number }) {
  const [data, setData] = useState(hoje);
  const [escolhido, setEscolhido] = useState<number | undefined>(inicial);
  const jogos = useQuery({
    queryKey: ["panorama-jogos", data],
    queryFn: async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const r = await fetch(`/api/jogos?data=${data}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const j = await r.json() as { jogos?: JogoLista[]; erro?: string };
      if (j.erro) throw new Error(j.erro);
      return (j.jogos ?? []).sort((a, b) => a.hora.localeCompare(b.hora));
    },
    staleTime: 5 * 60_000,
  });
  const ler = useServerFn(panoramaPartidaIA);
  const guardado = useQuery({ queryKey: ["panorama", escolhido], queryFn: () => ler({ data: { fixture: escolhido!, gerar: false } }), enabled: !!escolhido });
  const gerar = useMutation({ mutationFn: () => ler({ data: { fixture: escolhido!, gerar: true } }), onSuccess: () => void guardado.refetch() });
  const jogo = jogos.data?.find((j) => j.id === escolhido);
  const resposta = gerar.data && "texto" in gerar.data ? gerar.data : guardado.data && "texto" in guardado.data ? guardado.data : null;
  const erro = gerar.data && "erro" in gerar.data ? gerar.data.erro : gerar.isError ? "Não foi possível gerar agora. Tente de novo." : "";
  const porLiga = [...(jogos.data ?? []).reduce((m, j) => m.set(j.liga, [...(m.get(j.liga) ?? []), j]), new Map<string, JogoLista[]>())];
  return <div className="space-y-4">
    <section className="rounded-xl border border-border bg-card p-4">
      <label className="block text-sm font-medium text-foreground">Data
        <input type="date" value={data} onChange={(e) => { setData(e.target.value); setEscolhido(undefined); }} className="ml-2 rounded-md border border-border bg-background px-2 py-1 text-sm" />
      </label>
      <label className="mt-3 block text-sm font-medium text-foreground">Partida
        <select value={escolhido ?? ""} onChange={(e) => { setEscolhido(Number(e.target.value) || undefined); gerar.reset(); }} className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-2 text-sm">
          <option value="">{jogos.isLoading ? "Carregando os jogos…" : jogos.data?.length ? "Escolha a partida" : "Nenhum jogo nesta data"}</option>
          {porLiga.map(([liga, js]) => <optgroup key={liga} label={liga}>{js.map((j) => <option key={j.id} value={j.id}>{hora(j.hora)} · {j.casa} × {j.fora}</option>)}</optgroup>)}
        </select>
      </label>
      {escolhido && <Button className="mt-3" disabled={gerar.isPending} onClick={() => gerar.mutate()}>{gerar.isPending ? "A IA está analisando… (até 1 minuto)" : resposta ? "🧠 Gerar de novo com os dados atuais" : "🧠 Gerar panorama completo"}</Button>}
      {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    </section>
    {resposta && <section className="rounded-xl border-2 border-primary/50 bg-card p-4" aria-label="Panorama da IA">
      <h2 className="font-display text-2xl text-foreground">{jogo ? `${jogo.casa} × ${jogo.fora}` : resposta.jogo}</h2>
      <p className="text-xs text-muted-foreground">{jogo ? `${jogo.liga} · ${hora(jogo.hora)} · ` : ""}gerado às {hora(resposta.geradoEm)}</p>
      <Texto texto={resposta.texto} />
      <p className="mt-4 text-[11px] text-muted-foreground">Panorama feito pela IA com os dados do app (chances, gols esperados, últimos jogos, mando, confronto direto, desfalques, análise em pontos, escanteios e cartões). É uma leitura, não uma certeza. Sem garantia de acerto.</p>
    </section>}
  </div>;
}

function Pagina() {
  const { jogo } = Route.useSearch();
  const { userId, carregando } = useContaApostas();
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">🧠 Panorama da partida</h1>
      <p className="mt-1 text-sm text-muted-foreground">Escolha um jogo de futebol e a IA cruza todos os dados dele para mostrar o que pode acontecer.</p>
      <Link to="/panorama-estatisticas" className="mt-2 inline-block text-sm text-accent underline">📊 Estatísticas do panorama →</Link>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para usar o panorama (ele usa crédito de IA).</p><EntrarApostas /></div>
      : <Conteudo {...(jogo ? { inicial: jogo } : {})} />}
  </main>;
}
