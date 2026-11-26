import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Pencil, Trash2, Ticket, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntrarApostas, SairApostas, useContaApostas } from "@/components/ContaApostas";
import { ApostaDialog } from "@/components/ApostaDialog";
import { INTERVALO_APOSTAS_MS, opcoesDeAtualizacao } from "@/lib/atualizacao";
import { listarApostas, alterarResultado, excluirAposta } from "@/lib/apostas.functions";
import { balançoApostas, apostasDoPeriodo, desempenhoPor, tipoMercado, dinheiro, resultadoAposta, nomesStatus, type Aposta, type StatusAposta } from "@/lib/apostas";
import { lerInicioEstatisticas } from "@/lib/estatisticas.functions";

export const Route = createFileRoute("/apostas")({
  head: () => ({ meta: [
    { title: "Minhas apostas — Ganhos e perdas | Craque IA" },
    { name: "description", content: "Registro pessoal de apostas, unidades, ganhos, perdas e saldo líquido." },
    { property: "og:title", content: "Minhas apostas — Craque IA" },
    { property: "og:description", content: "Acompanhe seu balanço pessoal de apostas de futebol." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ApostasPage,
});

function ApostasPage() {
  const { userId, carregando } = useContaApostas();
  return <main className="pitch min-h-screen px-4 py-12"><div className="mx-auto max-w-3xl">
    <header className="mb-8 text-center">
      <Link to="/" className="font-display text-sm text-accent">CRAQUE IA</Link>
      <h1 className="mt-3 font-display text-5xl uppercase">Minhas apostas</h1>
      <p className="mt-2 text-muted-foreground">Unidade: R$ 22,22</p>
      <div className="mt-3 flex items-center justify-center gap-3"><Button asChild variant="outline" size="sm"><Link to="/jogos">Jogos e mercados</Link></Button>{userId && <SairApostas />}</div>
    </header>
    {carregando ? <p className="text-center">Carregando conta…</p> : userId ? <ApostasLista userId={userId} /> : <EntrarApostas />}
  </div></main>;
}

function ApostasLista({ userId }: { userId: string }) {
  const listar = useServerFn(listarApostas);
  const lerInicio = useServerFn(lerInicioEstatisticas);
  const periodo = useQuery({ queryKey: ["estatisticas-inicio", userId], queryFn: () => lerInicio(), ...opcoesDeAtualizacao });
  const alterar = useServerFn(alterarResultado);
  const excluir = useServerFn(excluirAposta);
  const queryClient = useQueryClient();
  const consulta = useQuery({
    queryKey: ["apostas", userId],
    queryFn: () => listar(),
    refetchInterval: INTERVALO_APOSTAS_MS,
    ...opcoesDeAtualizacao,
  });
  const [editar, setEditar] = useState<Aposta | null>(null);
  const [excluirId, setExcluirId] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  async function resultado(id: string, status: StatusAposta) {
    setOcupado(true); setErro("");
    try { await alterar({ data: { id, status } }); await queryClient.invalidateQueries({ queryKey: ["apostas"] }); }
    catch { setErro("Não foi possível atualizar o resultado."); }
    finally { setOcupado(false); }
  }
  async function remover(id: string) {
    setOcupado(true); setErro("");
    try { await excluir({ data: { id } }); setExcluirId(null); await queryClient.invalidateQueries({ queryKey: ["apostas"] }); }
    catch { setErro("Não foi possível excluir a aposta."); }
    finally { setOcupado(false); }
  }
  if (consulta.isPending || periodo.isPending) return <p className="text-center">Carregando apostas…</p>;
  if (!consulta.data || periodo.isError) return <div className="text-center"><p role="alert" className="text-destructive">Não foi possível carregar suas apostas.</p><Button variant="outline" onClick={() => { void consulta.refetch(); void periodo.refetch(); }}>Tentar novamente</Button></div>;
  const apostas = consulta.data;
  const apostasPeriodo = apostasDoPeriodo(apostas, periodo.data ?? null);
  const b = balançoApostas(apostasPeriodo);
  const pendentesHistorico = apostas.filter((a) => a.status === "pendente").length;
  return <>
    {periodo.data && <p className="mb-3 text-sm text-muted-foreground">Estatísticas desde {new Date(periodo.data).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>}
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Balanço de apostas">
      {[["Ganhos líquidos", b.ganhos, "text-primary"], ["Perdas", b.perdas, "text-destructive"], ["Saldo líquido", b.lucro, b.lucro < 0 ? "text-destructive" : "text-primary"], ["Total apostado", b.apostado, "text-foreground"], ["Retorno recebido", b.retorno, "text-foreground"], ["Em aberto", b.pendente, "text-muted-foreground"]].map(([nome, valor, cor]) => <div key={nome} className="rounded-lg border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{nome}</p><p className={`mt-1 font-display text-3xl ${cor}`}>{dinheiro(Number(valor))}</p></div>)}
    </section>
    <Desempenho apostas={apostasPeriodo} />
    <div className="my-6 flex items-center justify-between gap-2"><h2 className="font-display text-2xl">Histórico de apostas</h2><span className="flex items-center gap-2 text-xs text-muted-foreground">{apostas.length} registros · {pendentesHistorico} pendentes<Button size="sm" variant="outline" disabled={consulta.isFetching} onClick={() => consulta.refetch()}><RefreshCw className={consulta.isFetching ? "animate-spin" : undefined} />Atualizar</Button></span></div>
    {erro && <p role="alert" className="mb-3 text-destructive">{erro}</p>}
    {apostas.length === 0 && <div className="space-y-3 py-8 text-center"><Ticket className="mx-auto h-8 w-8 text-muted-foreground" /><p className="text-muted-foreground">Nenhuma aposta registrada.</p><Button asChild variant="outline"><Link to="/jogos">Ver mercados</Link></Button></div>}
    <div className="space-y-3">{apostas.map((a) => {
      const r = resultadoAposta(a);
      return <article key={a.id} className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-xs text-muted-foreground">{new Date(a.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p><h3 className="mt-1 break-words font-semibold">{a.jogo}</h3>{Array.isArray(a.pernas) ? <ul className="mt-1 space-y-0.5 text-sm text-primary">{(a.pernas as { jogo: string; mercado: string }[]).map((p, i) => <li key={i}>{p.jogo}: {p.mercado}</li>)}</ul> : <p className="mt-1 text-sm text-primary">{a.mercado}</p>}</div><div className="flex shrink-0 gap-1"><Button size="icon" variant="ghost" title="Editar aposta" aria-label="Editar aposta" disabled={ocupado} onClick={() => setEditar(a)}><Pencil /></Button><Button size="icon" variant="ghost" title="Excluir aposta" aria-label="Excluir aposta" disabled={ocupado} onClick={() => setExcluirId(a.id)}><Trash2 /></Button></div></div>
        <p className="mt-3 text-xs text-muted-foreground">{a.unidades} un. · {dinheiro(r.valor)} · cotação {a.odd.toLocaleString("pt-BR")}</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><label className="text-xs">Resultado informado<select aria-label={`Resultado: ${a.jogo} — ${a.mercado}`} className="ml-2 rounded border border-input bg-background p-2 text-foreground" value={a.status} disabled={ocupado} onChange={(e) => resultado(a.id, e.target.value as StatusAposta)}>{Object.entries(nomesStatus).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label><strong className={r.lucro < 0 ? "text-destructive" : "text-primary"}>{a.status === "pendente" ? "Em aberto" : `Líquido: ${dinheiro(r.lucro)}`}</strong></div>
        {excluirId === a.id && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"><span className="text-sm">Excluir este registro?</span><Button size="sm" variant="destructive" disabled={ocupado} onClick={() => remover(a.id)}>Confirmar exclusão</Button><Button size="sm" variant="outline" onClick={() => setExcluirId(null)}>Cancelar</Button></div>}
      </article>;
    })}</div>
    {editar && <ApostaDialog key={editar.id} selecao={editar} existente={editar} onClose={() => setEditar(null)} />}
  </>;
}
function Desempenho({ apostas }: { apostas: (Aposta & { liga: string | null })[] }) {
  const grupos = [["Por mercado", desempenhoPor(apostas, tipoMercado)], ["Por campeonato", desempenhoPor(apostas, (a) => a.liga ?? (Array.isArray(a.pernas) ? "Múltiplas" : "Sem campeonato"))]] as const;
  if (!grupos[0][1].length) return null;
  return <section className="mt-6 grid gap-4 md:grid-cols-2" aria-label="Onde você ganha e perde">
    {grupos.map(([titulo, linhas]) => <div key={titulo} className="rounded-lg border border-border bg-card p-4">
      <h2 className="font-display text-xl">{titulo}</h2>
      <p className="text-xs text-muted-foreground">Só apostas resolvidas · do maior lucro ao maior prejuízo</p>
      <ul className="mt-3 divide-y divide-border text-sm">{linhas.map((l) => <li key={l.nome} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span className="min-w-0"><strong className="break-words">{l.nome}</strong><span className="block text-xs text-muted-foreground">{l.apostas} apostas · {l.ganhou}V {l.perdeu}D · acerto {l.acerto}%</span></span>
        <span className={`text-right ${l.lucro < 0 ? "text-destructive" : "text-primary"}`}><strong>{dinheiro(l.lucro)}</strong><span className="block text-xs">ROI {l.roi > 0 ? "+" : ""}{l.roi}%</span></span>
      </li>)}</ul>
    </div>)}
  </section>;
}
