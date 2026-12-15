import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { useCupom } from "@/lib/cupom";
import { jogadoresNBA, jogosNBA } from "@/lib/nba.functions";
import { mercadosNBA } from "@/lib/nba";

type JogoFut = { id: number; hora: string; liga: string; casa: string; fora: string; placar?: string | null;
  percent?: { casa: number; empate: number; fora: number }; principais?: { nome: string; prob: number }[]; mercados?: { nome: string; prob: number }[]; mercadosTodos?: { nome: string; prob: number }[] };
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/**
 * Minhas apostas (pedido do usuário): escolher Futebol ou NBA, a data, o jogo e o mercado (com a chance do app),
 * em vez de digitar. O mercado escolhido vai para as seleções da aposta.
 */
export function EscolherMercado() {
  const cupom = useCupom();
  const [esporte, setEsporte] = useState<"futebol" | "nba" | null>(null);
  const [data, setData] = useState(hoje);
  const [jogoId, setJogoId] = useState("");
  const [busca, setBusca] = useState("");
  const [escrito, setEscrito] = useState(""), [chanceEscrita, setChanceEscrita] = useState("");
  const guardados = useQuery({
    queryKey: ["jogos-guardados", data], enabled: esporte === "futebol", staleTime: 30_000, retry: 0,
    queryFn: async ({ signal }) => {
      const r = await fetch(`/api/jogos?data=${data}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
      const j = await r.json() as { jogos?: JogoFut[]; erro?: string };
      if (!r.ok || j.erro) throw new Error(j.erro ?? "Não foi possível carregar os jogos.");
      return j;
    },
  });
  const fut = useQuery({
    queryKey: ["escolher", "futebol", data], enabled: esporte === "futebol", staleTime: 5 * 60_000, retry: 0,
    queryFn: async ({ signal }) => {
      const { supabase } = await import("@/integrations/supabase/client");
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const r = await fetch(`/api/jogos?data=${data}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
      const j = await r.json() as { jogos?: JogoFut[]; erro?: string };
      if (!r.ok || j.erro) throw new Error(j.erro ?? "Não foi possível atualizar os jogos.");
      return (j.jogos ?? []).sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora));
    },
  });
  const listaFut = [...(fut.data ?? guardados.data?.jogos ?? [])].sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora));
  const nba = useQuery({ queryKey: ["nba", "ultimos15", data], queryFn: () => jogosNBA({ data: { data } }), enabled: esporte === "nba", staleTime: 60_000 });
  const jogoNBA = nba.data?.find((j) => j.id === jogoId);
  const jog = useQuery({
    queryKey: ["nba", "jogadores", jogoId], enabled: esporte === "nba" && !!jogoNBA?.casa.id && !!jogoNBA?.fora.id,
    queryFn: () => jogadoresNBA({ data: { eventoId: jogoNBA!.id, hora: jogoNBA!.hora, casaId: jogoNBA!.casa.id ?? "", casa: jogoNBA!.casa.nome, foraId: jogoNBA!.fora.id ?? "", fora: jogoNBA!.fora.nome } }),
  });
  const jogoFut = listaFut.find((j) => String(j.id) === jogoId);

  // Mercados do jogo escolhido, maior chance primeiro, sem repetir.
  const mercados: { nome: string; prob: number }[] = (() => {
    if (esporte === "futebol" && jogoFut) {
      const p = jogoFut.percent;
      const xs = [...(p ? [{ nome: `Vitória ${jogoFut.casa}`, prob: p.casa }, { nome: "Empate", prob: p.empate }, { nome: `Vitória ${jogoFut.fora}`, prob: p.fora }] : []),
        ...(jogoFut.principais ?? []), ...(jogoFut.mercados ?? []), ...(jogoFut.mercadosTodos ?? [])];
      return [...new Map(xs.map((m) => [m.nome, m])).values()];
    }
    if (esporte === "nba" && jogoNBA) {
      const jogadores = jog.data && "mercados" in jog.data ? jog.data.mercados.map((m) => ({ nome: `${m.jogador} · ${m.nome}`, prob: m.prob })) : [];
      return [...mercadosNBA(jogoNBA), ...jogadores];
    }
    return [];
  })().filter((m) => !busca.trim() || m.nome.toLowerCase().includes(busca.trim().toLowerCase())).sort((a, b) => b.prob - a.prob);
  const nomeJogo = esporte === "futebol" && jogoFut ? `${jogoFut.casa} × ${jogoFut.fora}` : jogoNBA ? `${jogoNBA.fora.nome} @ ${jogoNBA.casa.nome}` : "";
  const fixture = Number(jogoId);
  const noCupom = (nome: string) => cupom.lista.some((x) => x.fixture_id === fixture && x.mercado === nome);
  const jogos: { id: string; texto: string }[] = esporte === "futebol" ? listaFut.map((j) => ({ id: String(j.id), texto: `${hora(j.hora)} · ${j.casa} × ${j.fora} (${j.liga})${j.placar ? ` · ${j.placar}` : ""}` }))
    : esporte === "nba" ? [...(nba.data ?? [])].sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora)).map((j) => ({ id: j.id, texto: `${hora(j.hora)} · ${j.fora.nome} @ ${j.casa.nome}${j.encerrado ? " (encerrado)" : ""}` })) : [];
  const carregando = esporte === "futebol" ? !listaFut.length && (fut.isPending || guardados.isPending) : esporte === "nba" ? nba.isLoading : false;

  return <div className="mt-3 rounded-lg border border-border p-3">
    <p className="text-sm font-medium text-foreground">Escolher jogo e mercado</p>
    <div className="mt-2 flex flex-wrap gap-2">
      {([["futebol", "⚽ Futebol"], ["nba", "🏀 NBA"]] as const).map(([v, t]) => <Button key={v} size="sm" variant={esporte === v ? "default" : "outline"} onClick={() => { setEsporte(v); setJogoId(""); setBusca(""); }}>{t}</Button>)}
      {esporte && <Input type="date" value={data} onChange={(e) => { if (e.target.value) { setData(e.target.value); setJogoId(""); } }} className="h-9 w-40" />}
    </div>
    {esporte && <label className="mt-2 block text-xs text-muted-foreground">Jogo
      <select value={jogoId} onChange={(e) => { setJogoId(e.target.value); setBusca(""); }} className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-2 text-sm text-foreground">
        <option value="">{carregando ? "Carregando os jogos…" : jogos.length ? "Escolha o jogo" : "Nenhum jogo nesta data"}</option>
        {jogos.map((j) => <option key={j.id} value={j.id}>{j.texto}</option>)}
      </select>
    </label>}
    {esporte === "futebol" && fut.isError && <div role="alert" className="mt-2 text-xs text-destructive">
      <p>{listaFut.length ? "Não foi possível atualizar a fonte. Os jogos guardados continuam disponíveis." : "Não foi possível carregar os jogos."}</p>
      <Button size="sm" variant="outline" disabled={fut.isFetching || guardados.isFetching} onClick={() => { void fut.refetch(); void guardados.refetch(); }}>Tentar de novo</Button>
    </div>}
    {jogoId && <>
      <Input className="mt-2" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar mercado (ex.: gols, escanteios, pontos, nome do jogador)" />
      {/* Mercado escrito à mão, ligado ao jogo escolhido (pedido do usuário): entra nas estatísticas pelo texto escrito. */}
      <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-border p-2">
        <label className="min-w-[12rem] flex-1 text-xs text-muted-foreground">Ou escreva o mercado<Input value={escrito} onChange={(e) => setEscrito(e.target.value)} placeholder="Ex.: Flamengo vence o 1º tempo" /></label>
        <label className="w-24 text-xs text-muted-foreground">Chance (%)<Input inputMode="decimal" value={chanceEscrita} onChange={(e) => setChanceEscrita(e.target.value)} placeholder="opcional" /></label>
        <Button size="sm" variant="outline" disabled={!escrito.trim()} onClick={() => {
          const p = Number(chanceEscrita.replace(",", "."));
          cupom.adicionar([{ fixture_id: fixture, jogo: nomeJogo, mercado: escrito.trim().slice(0, 300), probabilidade: p >= 0 && p <= 100 ? Math.round(p) : 0 }]);
          setEscrito(""); setChanceEscrita("");
        }}>Adicionar</Button>
      </div>
      {esporte === "nba" && jog.isLoading && <p className="mt-1 animate-pulse text-xs text-muted-foreground">Carregando os jogadores… (na primeira vez pode demorar)</p>}
      {!mercados.length ? <p className="mt-2 text-xs text-muted-foreground">Nenhum mercado {busca ? "com esse nome" : "do app para este jogo"}.</p>
        : <ul className="mt-2 max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">{mercados.map((m) => <li key={m.nome} className="flex items-center justify-between gap-2 px-2 py-1.5 text-sm">
          <span className="min-w-0 text-foreground">{m.nome}</span>
          <span className="flex shrink-0 items-center gap-2"><Prob prob={Math.round(m.prob)} />
            {noCupom(m.nome) ? <span className="text-xs text-primary">✓ adicionado</span>
              : <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => cupom.adicionar([{ fixture_id: fixture, jogo: nomeJogo, mercado: m.nome, probabilidade: Math.round(m.prob) }])}>Adicionar</Button>}</span>
        </li>)}</ul>}
    </>}
  </div>;
}
