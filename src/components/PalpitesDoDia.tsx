import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { useCupom } from "@/lib/cupom";
import { palpitesDoDia, type PalpiteDiaConferido, type ResultadoDia } from "@/lib/palpites-dia.functions";

const hojeBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

function Selo({ r }: { r: ResultadoDia }) {
  if (!r) return <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">aguardando</span>;
  const cor = r === "ganhou" ? "bg-primary/20 text-primary" : r === "perdeu" ? "bg-destructive/20 text-destructive" : "bg-muted text-muted-foreground";
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${cor}`}>{r === "ganhou" ? "✓ bateu" : r === "perdeu" ? "✗ perdeu" : "anulada"}</span>;
}

/** Aba "4 do dia": 2 simples e 2 múltiplas (odd 1,45–1,65) de futebol e NBA, com confrontos diretos. */
export function PalpitesDoDia() {
  const { userId } = useContaApostas();
  const [data, setData] = useState(hojeBRT());
  const ler = useServerFn(palpitesDoDia);
  const q = useQuery({ queryKey: ["dia4", data, userId], queryFn: () => ler({ data: { data } }), enabled: !!userId, refetchInterval: 2 * 60_000 });
  const cupom = useCupom();
  const navegar = useNavigate();
  const levar = (p: PalpiteDiaConferido) => {
    cupom.adicionar(p.pernas.map((x) => ({ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) })));
    const esportes = new Set(p.pernas.map((x) => x.esporte));
    void navegar({ to: "/apostas", search: esportes.size === 1 ? { esporte: [...esportes][0]! } : {} });
  };
  const lista = q.data?.palpites ?? [];
  const resolvidos = lista.filter((p) => p.resultado === "ganhou" || p.resultado === "perdeu");
  return <div>
    <p className="mb-2 text-center text-muted-foreground">Só 4 palpites por dia, futebol e NBA juntos: <strong className="text-foreground">2 simples</strong> e <strong className="text-foreground">2 múltiplas</strong> de 2 ou 3 jogos, todas com odd entre <strong className="text-foreground">1,45 e 1,65</strong>, escolhidas pela maior chance de bater.</p>
    <p className="mb-4 text-center text-xs text-muted-foreground">Chance = modelo do app + confrontos diretos + correção pelo histórico de acertos, misturada com a chance da odd da 99play. Só entra o que tem valor (EV+). Os palpites de cada dia ficam fixos depois de saírem.</p>
    <div className="mb-4 flex items-center justify-center gap-2">
      <label className="text-xs text-muted-foreground">Data <Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} className="inline-block w-auto" /></label>
      {data !== hojeBRT() && <Button size="sm" variant="outline" onClick={() => setData(hojeBRT())}>Hoje</Button>}
    </div>
    {!userId ? <div className="space-y-2 text-center"><p className="text-sm text-muted-foreground">Entre na sua conta para ver os 4 do dia (usa as odds da 99play).</p><EntrarApostas /></div>
      : q.isLoading ? <p className="animate-pulse text-center text-sm text-muted-foreground">Cruzando futebol, NBA, confrontos diretos e odds da 99play… na primeira vez do dia pode levar até um minuto.</p>
      : q.isError ? <p className="text-center text-sm text-destructive">Não foi possível montar os palpites agora. Tente de novo em alguns minutos.</p>
      : <>
        {q.data?.aviso && <p className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">{q.data.aviso}</p>}
        {lista.length === 0 ? <p className="text-center text-sm text-muted-foreground">Nenhum palpite nesta data.</p>
          : <div className="space-y-3">{lista.map((p, i) => <article key={i} className={`rounded-xl border-2 p-4 ${p.resultado === "ganhou" ? "border-primary/70" : p.resultado === "perdeu" ? "border-destructive/60" : "border-border"} bg-card`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-foreground">{p.tipo === "simples" ? "Simples" : `Múltipla · ${p.pernas.length} jogos`} · odd <span className="text-primary">{odd(p.odd)}</span></h3>
              <span className="flex items-center gap-2"><Prob prob={Math.round(p.chance)} /><Selo r={p.resultado} /></span>
            </div>
            <ul className="mt-2 divide-y divide-border">{p.pernas.map((x) => <li key={`${x.esporte}-${x.fixture}-${x.mercado}`} className="py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-foreground">{x.esporte === "nba" ? "🏀" : "⚽"} <strong>{x.mercado}</strong></span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">odd {odd(x.odd)} · {Math.round(x.chance)}%{p.pernas.length > 1 && <Selo r={x.resultado} />}</span>
              </div>
              <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}{x.confronto ? ` · ${x.confronto}` : " · sem confrontos diretos recentes"}</p>
            </li>)}</ul>
            {p.resultado === null && p.pernas.every((x) => Date.parse(x.hora) > Date.now()) && <Button size="sm" variant="outline" className="mt-2" onClick={() => levar(p)}>Levar para o cupom e registrar</Button>}
          </article>)}</div>}
        {resolvidos.length > 0 && <p className="mt-4 text-center text-sm text-muted-foreground">Nesta data: <strong className="text-foreground">{resolvidos.filter((p) => p.resultado === "ganhou").length} de {resolvidos.length}</strong> bateram.</p>}
        <p className="mt-4 text-center text-xs text-muted-foreground">Odds lidas da 99play na hora em que o palpite saiu: confira na casa antes de apostar. Sem garantia de acerto. <Link to="/apostas" className="text-accent underline">Minhas apostas →</Link></p>
      </>}
  </div>;
}
