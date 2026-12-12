import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { palpitesIADoDia } from "@/lib/palpites-dia.functions";
import { linkEvento99 } from "@/lib/odds-99play";

const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

/** "🤖 Palpites da IA do dia": até 10 palpites de futebol e NBA escolhidos pela IA, gerados uma vez por dia. */
export function PalpitesIADia({ data }: { data: string }) {
  const ler = useServerFn(palpitesIADoDia);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ia-dia", data], queryFn: () => ler({ data: { data, gerar: false } }), refetchInterval: 5 * 60_000 });
  const gerar = useMutation({ mutationFn: () => ler({ data: { data, gerar: true } }), onSuccess: (r) => qc.setQueryData(["ia-dia", data], r) });
  const r = gerar.data ?? q.data;
  const dia = r && "dia" in r ? r.dia : null;
  const erro = r && "erro" in r ? r.erro : null;
  const conferidos = dia?.palpites.filter((p) => p.resultado === "ganhou" || p.resultado === "perdeu") ?? [];
  return <section className="mb-6 rounded-xl border-2 border-accent bg-card p-4" aria-label="Palpites da IA do dia">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold text-foreground">🤖 Palpites da IA do dia</h2>
      <Link to="/desempenho" className="text-xs text-accent underline">Ver no painel →</Link>
    </div>
    <p className="text-xs text-muted-foreground">A IA escolhe até 10 palpites de futebol e NBA entre os que têm odd da 99play e chance de 55% ou mais (sem filtro de EV), olhando chance, odd, confronto direto, estatísticas e o pré-jogo. São gerados uma vez por dia e ficam guardados.</p>
    {q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Carregando…</p>
      : !dia ? <div className="mt-3 space-y-2">
        <Button size="sm" disabled={gerar.isPending} onClick={() => gerar.mutate()}>{gerar.isPending ? "A IA está escolhendo… (pode levar até 1 minuto)" : "Gerar os palpites da IA de hoje"}</Button>
        {erro && <p className="text-sm text-muted-foreground">{erro}</p>}
        {gerar.isError && <p role="alert" className="text-sm text-destructive">Não foi possível gerar agora. Tente de novo.</p>}
      </div>
      : <>
        {!("filtro" in dia && dia.filtro === "sem-ev") && dia.palpites.every((p) => Date.parse(p.hora) > Date.now()) && <div className="mt-2 space-y-1">
          <p className="text-xs text-muted-foreground">Esta lista foi gerada com o filtro de EV 5%+.</p>
          <Button size="sm" variant="outline" disabled={gerar.isPending} onClick={() => gerar.mutate()}>{gerar.isPending ? "A IA está escolhendo…" : "Gerar de novo sem o filtro de EV"}</Button>
        </div>}
        {dia.resumo && <p className="mt-2 text-sm text-foreground">{dia.resumo}</p>}
        {conferidos.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Até agora: <strong className="text-foreground">{conferidos.filter((p) => p.resultado === "ganhou").length}/{conferidos.length}</strong> acertos</p>}
        <ul className="mt-2 divide-y divide-border">{dia.palpites.map((p) => <li key={`${p.esporte}-${p.fixture}-${p.mercado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0">
            <p className="text-foreground">{p.esporte === "nba" ? "🏀" : "⚽"} <strong>{p.mercado}</strong> {p.confianca === "alta" && <span className="ml-1 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">confiança alta</span>}</p>
            <p className="text-xs text-muted-foreground">{p.jogo} · {hora(p.hora)} · odd {odd(p.odd)} · EV {p.ev > 0 ? "+" : ""}{String(p.ev).replace(".", ",")}%</p>
            {p.motivo && <p className="text-[11px] text-muted-foreground">🤖 {p.motivo}</p>}
          </div>
          <span className="flex items-center gap-2"><Prob prob={Math.round(p.chance)} />
            {p.resultado === "ganhou" ? <span className="font-semibold text-primary">✓</span> : p.resultado === "perdeu" ? <span className="font-semibold text-destructive">✗</span> : p.resultado === "anulada" ? <span className="text-xs text-muted-foreground">anulada</span>
              : <>{p.evento99 && <a href={linkEvento99(p.evento99)} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a>}<BotaoCupom sel={{ fixture_id: p.fixture, jogo: p.jogo, mercado: p.mercado, probabilidade: Math.round(p.chance) }} /></>}</span>
        </li>)}</ul>
        <p className="mt-2 text-[11px] text-muted-foreground">Gerados às {new Date(dia.geradoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}. A odd da 99play muda: confira antes de apostar.</p>
      </>}
  </section>;
}
