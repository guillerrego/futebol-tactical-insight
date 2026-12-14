import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useContaApostas } from "@/components/ContaApostas";
import { listarApostas } from "@/lib/apostas.functions";
import { lerBanca, salvarBanca } from "@/lib/banca.functions";
import { LIMITE_PADRAO, PCT_PADRAO, resumoBanca } from "@/lib/banca";
import { dinheiro } from "@/lib/apostas";

const numero = (v: string) => Number(v.replace(/\s/g, "").replace(/\./g, "").replace(",", "."));
const sinal = (c: number) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${dinheiro(Math.abs(c))}`;

/** Dados do controle de banca da conta: configuração e resumo com as apostas registradas. */
export function useBanca() {
  const { userId } = useContaApostas();
  const ler = useServerFn(lerBanca), listar = useServerFn(listarApostas);
  const cfg = useQuery({ queryKey: ["banca"], queryFn: () => ler(), enabled: !!userId, staleTime: 60_000 });
  const apostas = useQuery({ queryKey: ["apostas"], queryFn: () => listar(), enabled: !!userId && !!cfg.data, refetchInterval: 60_000 });
  const resumo = cfg.data && apostas.data ? resumoBanca(cfg.data, apostas.data) : null;
  return { userId, cfg, apostas, resumo };
}

/** Faixa curta no topo da página inicial: banca, aposta sugerida e quanto ainda pode perder hoje. */
export function BancaResumo() {
  const { userId, cfg, resumo } = useBanca();
  if (!userId || cfg.isLoading) return null;
  if (!cfg.data) return <p className="mb-4 text-center text-xs"><Link to="/apostas" className="text-accent underline">💰 Configurar controle de banca →</Link></p>;
  if (!resumo) return null;
  const cor = resumo.status === "parar" ? "border-destructive bg-destructive/15" : resumo.status === "perto" ? "border-amber-500/60 bg-amber-500/10" : "border-border bg-card";
  return <Link to="/apostas" className={`mb-6 block rounded-xl border p-3 text-sm ${cor}`}>
    {resumo.status === "parar" ? <p className="font-semibold text-destructive">🛑 Limite de perda do dia atingido ({sinal(resumo.hoje.lucro)} hoje). Pare por hoje.</p>
      : <p className="text-foreground">💰 Banca <strong>{dinheiro(resumo.bancaAtual)}</strong> · aposta sugerida <strong>{dinheiro(resumo.apostaSugerida)}</strong> · hoje <strong className={resumo.hoje.lucro > 0 ? "text-primary" : resumo.hoje.lucro < 0 ? "text-destructive" : ""}>{sinal(resumo.hoje.lucro)}</strong>
        {resumo.status === "perto" ? <span className="text-amber-500"> · ⚠️ perto do limite: ainda pode arriscar {dinheiro(resumo.hoje.restante)}</span> : <span className="text-muted-foreground"> · ainda pode arriscar {dinheiro(resumo.hoje.restante)} hoje</span>}</p>}
  </Link>;
}

/** Quadro completo (página Minhas apostas): configurar e acompanhar a banca. */
export function ControleBanca() {
  const queryClient = useQueryClient();
  const { cfg, resumo } = useBanca();
  const salvar = useServerFn(salvarBanca);
  const [editando, setEditando] = useState(false);
  const [banca, setBanca] = useState(""), [pct, setPct] = useState(String(PCT_PADRAO)), [limite, setLimite] = useState(String(LIMITE_PADRAO));
  const m = useMutation({
    mutationFn: (recomecar: boolean) => salvar({ data: { bancaCentavos: Math.round(numero(banca) * 100), pct: numero(pct), limiteApostas: numero(limite), recomecar } }),
    onSuccess: (c) => { queryClient.setQueryData(["banca"], c); setEditando(false); },
  });
  const abrir = () => {
    if (cfg.data) { setBanca((cfg.data.bancaCentavos / 100).toFixed(2).replace(".", ",")); setPct(String(cfg.data.pct).replace(".", ",")); setLimite(String(cfg.data.limiteApostas)); }
    setEditando(true);
  };
  const valido = numero(banca) >= 1 && numero(pct) >= 0.5 && numero(pct) <= 10 && numero(limite) >= 1 && numero(limite) <= 20;
  if (cfg.isLoading) return null;
  return <section className="mb-6 rounded-xl border-2 border-primary/40 bg-card p-4" aria-label="Controle de banca">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold text-foreground">💰 Controle de banca</h2>
      {cfg.data && !editando && <Button size="sm" variant="outline" onClick={abrir}>Ajustar</Button>}
    </div>
    {!cfg.data && !editando ? <div className="mt-2 space-y-2">
      <p className="text-sm text-muted-foreground">Informe o dinheiro separado só para apostar. O app sugere o valor de cada aposta e avisa quando você chegar no limite de perda do dia.</p>
      <Button onClick={abrir}>Configurar minha banca</Button>
    </div> : editando ? <div className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-muted-foreground">Banca (R$)<Input inputMode="decimal" value={banca} onChange={(e) => setBanca(e.target.value)} placeholder="1.250,00" /></label>
        <label className="text-xs text-muted-foreground">% da banca por aposta<Input inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="2" /></label>
        <label className="text-xs text-muted-foreground">Parar após perder (em apostas)<Input inputMode="decimal" value={limite} onChange={(e) => setLimite(e.target.value)} placeholder="4" /></label>
      </div>
      {valido && <p className="text-xs text-muted-foreground">Aposta sugerida: <strong className="text-foreground">{dinheiro(Math.round(numero(banca) * numero(pct)))}</strong> · limite de perda do dia: <strong className="text-foreground">{dinheiro(Math.round(numero(banca) * numero(pct) * numero(limite)))}</strong></p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!valido || m.isPending} onClick={() => m.mutate(!cfg.data)}>{m.isPending ? "Salvando…" : "Salvar"}</Button>
        {cfg.data && <Button variant="outline" disabled={!valido || m.isPending} onClick={() => m.mutate(true)} title="A banca informada passa a valer a partir de agora">Salvar e recomeçar a contagem</Button>}
        <Button variant="ghost" onClick={() => setEditando(false)}>Cancelar</Button>
      </div>
      {m.isError && <p role="alert" className="text-sm text-destructive">Não foi possível salvar. Tente de novo.</p>}
      <p className="text-[11px] text-muted-foreground">Comum: 1% a 2% por aposta e parar depois de perder o equivalente a 3 ou 4 apostas no dia. "Recomeçar" faz a banca informada valer a partir de agora; "Salvar" mantém a contagem das apostas desde o início.</p>
    </div> : resumo ? <div className="mt-3 space-y-2">
      {resumo.status === "parar" && <p className="rounded-lg border border-destructive bg-destructive/15 p-2 text-sm font-semibold text-destructive">🛑 Você chegou no limite de perda de hoje ({dinheiro(resumo.limiteDia)}). Pare por hoje e volte amanhã.</p>}
      {resumo.status === "perto" && <p className="rounded-lg border border-amber-500/60 bg-amber-500/10 p-2 text-sm text-amber-500">⚠️ Perto do limite do dia: contando as apostas em aberto, ainda pode arriscar {dinheiro(resumo.hoje.restante)}.</p>}
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div className="rounded-lg border border-border p-2"><p className="text-[11px] text-muted-foreground">Banca agora</p><p className="font-semibold text-foreground">{dinheiro(resumo.bancaAtual)}</p><p className={`text-[11px] ${resumo.lucroDesdeInicio >= 0 ? "text-primary" : "text-destructive"}`}>{sinal(resumo.lucroDesdeInicio)} desde o início</p></div>
        <div className="rounded-lg border border-border p-2"><p className="text-[11px] text-muted-foreground">Aposta sugerida</p><p className="font-semibold text-foreground">{dinheiro(resumo.apostaSugerida)}</p><p className="text-[11px] text-muted-foreground">{String(cfg.data!.pct).replace(".", ",")}% da banca</p></div>
        <div className="rounded-lg border border-border p-2"><p className="text-[11px] text-muted-foreground">Hoje</p><p className={`font-semibold ${resumo.hoje.lucro > 0 ? "text-primary" : resumo.hoje.lucro < 0 ? "text-destructive" : "text-foreground"}`}>{sinal(resumo.hoje.lucro)}</p><p className="text-[11px] text-muted-foreground">{resumo.hoje.apostas} apostas{resumo.hoje.pendente ? ` · ${dinheiro(resumo.hoje.pendente)} em aberto` : ""}</p></div>
        <div className="rounded-lg border border-border p-2"><p className="text-[11px] text-muted-foreground">Ainda pode arriscar hoje</p><p className="font-semibold text-foreground">{dinheiro(resumo.hoje.restante)}</p><p className="text-[11px] text-muted-foreground">limite {dinheiro(resumo.limiteDia)}</p></div>
      </div>
      <p className="text-[11px] text-muted-foreground">Conta as apostas registradas aqui em Minhas apostas desde {new Date(cfg.data!.inicio).toLocaleDateString("pt-BR")}. "Hoje" é pelo horário de Brasília.</p>
    </div> : <p className="mt-2 text-sm text-muted-foreground">Carregando…</p>}
  </section>;
}
