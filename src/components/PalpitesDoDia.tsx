import { useState } from "react";
import { emReais } from "@/lib/apostas";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { PalpitesIADia } from "@/components/PalpitesIADia";
import { useCupom } from "@/lib/cupom";
import { historicoPalpitesDia, palpitesDoDia, type PalpiteDiaConferido, type ResultadoDia } from "@/lib/palpites-dia.functions";
import { resumoPalpitesDia } from "@/lib/palpites-dia";
import { linkEvento99 } from "@/lib/odds-99play";
import { SeloVelvet, useOddsVelvet } from "@/components/OddVelvet";

const hojeBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

function Selo({ r }: { r: ResultadoDia }) {
  if (!r) return <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">aguardando</span>;
  const cor = r === "ganhou" ? "bg-primary/20 text-primary" : r === "perdeu" ? "bg-destructive/20 text-destructive" : "bg-muted text-muted-foreground";
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${cor}`}>{r === "ganhou" ? "✓ bateu" : r === "perdeu" ? "✗ perdeu" : "anulada"}</span>;
}

/** Aba "4 do dia": 2 simples e 2 múltiplas (odd 1,45–1,65) de futebol e NBA, com confrontos diretos. */
export function PalpitesDoDia({ dataInicial }: { dataInicial?: string | undefined } = {}) {
  const { userId } = useContaApostas();
  const [data, setData] = useState(dataInicial ?? hojeBRT());
  const ler = useServerFn(palpitesDoDia);
  const q = useQuery({ queryKey: ["dia4", data, userId], queryFn: () => ler({ data: { data } }), enabled: !!userId, refetchInterval: 2 * 60_000 });
  const cupom = useCupom();
  const navegar = useNavigate();
  const levar = (p: PalpiteDiaConferido) => {
    cupom.adicionar(p.pernas.map((x) => ({ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) })));
    void navegar({ to: "/apostas", search: { origem: "dia" } });
  };
  const lista = q.data?.palpites ?? [];
  const resolvidos = lista.filter((p) => p.resultado === "ganhou" || p.resultado === "perdeu");
  const velvet = useOddsVelvet(lista.flatMap((p) => p.pernas.filter((x) => x.resultado === null)));
  return <div>
    <p className="mb-2 text-center text-muted-foreground">Só 4 palpites por dia, futebol e NBA juntos: <strong className="text-foreground">2 simples</strong> e <strong className="text-foreground">2 múltiplas</strong> de 2 ou 3 jogos, todas com odd entre <strong className="text-foreground">1,45 e 1,65</strong>, escolhidas pela maior chance de bater.</p>
    <p className="mb-4 text-center text-xs text-muted-foreground">Chance = modelo do app + confrontos diretos + correção pelo histórico de acertos, misturada com a chance da odd da 99play. Só entra o que tem valor (EV+). Quando a Pinnacle tem o mercado, o app não pode dar mais de 10 pontos de chance acima dela; tipos de mercado que vêm acertando bem menos do que prometem ficam pausados. Os palpites de cada dia ficam fixos depois de saírem.</p>
    <p className="mb-3 text-center text-sm"><Link to="/dia-estatisticas" className="text-accent underline">Estatísticas das Certeiras do dia →</Link></p>
    <div className="mb-4 flex items-center justify-center gap-2">
      <label className="text-xs text-muted-foreground">Data <Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} className="inline-block w-auto" /></label>
      {data !== hojeBRT() && <Button size="sm" variant="outline" onClick={() => setData(hojeBRT())}>Hoje</Button>}
    </div>
    {userId && <PalpitesIADia data={data} />}
    {!userId ? <div className="space-y-2 text-center"><p className="text-sm text-muted-foreground">Entre na sua conta para ver as Certeiras do dia (usa as odds da 99play).</p><EntrarApostas /></div>
      : q.isLoading ? <p className="animate-pulse text-center text-sm text-muted-foreground">Cruzando futebol, NBA, confrontos diretos e odds da 99play… na primeira vez do dia pode levar até um minuto.</p>
      : q.isError ? <p className="text-center text-sm text-destructive">Não foi possível montar os palpites agora. Tente de novo em alguns minutos.</p>
      : <>
        {q.data?.aviso && <p className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">{q.data.aviso}</p>}
        {q.data?.pausados?.length ? <p className="mb-3 rounded-lg border border-border p-3 text-xs text-muted-foreground">⏸️ Pausados por errar demais: {q.data.pausados.map((p) => `${p.tipo} (acertou ${String(p.acerto).replace(".", ",")}% prometendo ${String(p.chanceMedia).replace(".", ",")}%, ${p.resolvidos} palpites)`).join(" · ")}. Voltam sozinhos quando o acerto melhorar.</p> : null}
        {lista.length === 0 ? <p className="text-center text-sm text-muted-foreground">Nenhum palpite nesta data.</p>
          : <div className="space-y-3">{lista.map((p, i) => <article key={i} className={`rounded-xl border-2 p-4 ${p.resultado === "ganhou" ? "border-primary/70" : p.resultado === "perdeu" ? "border-destructive/60" : "border-border"} bg-card`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-foreground">{p.tipo === "simples" ? "Simples" : `Múltipla · ${p.pernas.length} jogos`} · odd <span className="text-primary">{odd(p.odd)}</span></h3>
              <span className="flex items-center gap-2"><Prob prob={Math.round(p.chance)} /><Selo r={p.resultado} /></span>
            </div>
            <ul className="mt-2 divide-y divide-border">{p.pernas.map((x) => <li key={`${x.esporte}-${x.fixture}-${x.mercado}`} className="py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-foreground">{x.esporte === "nba" ? "🏀" : "⚽"} <strong>{x.mercado}</strong></span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">odd {odd(x.odd)}{x.resultado === null && <SeloVelvet odd99={x.odd} velvet={velvet(x)} />} · {Math.round(x.chance)}%{p.pernas.length > 1 && <Selo r={x.resultado} />}
                  {x.evento99 && x.resultado === null && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-90">Abrir na 99play ↗</a>}</span>
              </div>
              <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}{x.confronto ? ` · ${x.confronto}` : " · sem confrontos diretos recentes"}{x.pinnacle !== undefined ? ` · Pinnacle ${String(x.pinnacle).replace(".", ",")}%` : ""}</p>
            </li>)}</ul>
            {p.resultado === null && p.pernas.every((x) => Date.parse(x.hora) > Date.now()) && <Button size="sm" variant="outline" className="mt-2" onClick={() => levar(p)}>Levar para o cupom e registrar</Button>}
          </article>)}</div>}
        {resolvidos.length > 0 && <p className="mt-4 text-center text-sm text-muted-foreground">Nesta data: <strong className="text-foreground">{resolvidos.filter((p) => p.resultado === "ganhou").length} de {resolvidos.length}</strong> bateram.</p>}
        <p className="mt-4 text-center text-xs text-muted-foreground">Odds lidas da 99play na hora em que o palpite saiu: confira na casa antes de apostar. Sem garantia de acerto.</p>
      </>}
  </div>;
}

const dataBR = (d: string) => d.split("-").reverse().join("/");
const un = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(2).replace(".", ",")} un. (${emReais(n)})`;

/** Estatísticas de todos os dias do "4 do dia": acerto, chance prometida × real, lucro e ROI apostando 1 unidade. */
export function EstatisticasDia() {
  const ler = useServerFn(historicoPalpitesDia);
  const q = useQuery({ queryKey: ["dia4", "historico"], queryFn: () => ler(), refetchInterval: 5 * 60_000 });
  const dias = q.data?.dias ?? [];
  const todos = dias.flatMap((d) => d.palpites);
  const resumo = resumoPalpitesDia(todos);
  return <section className="rounded-xl border border-border bg-card p-4" aria-label="Estatísticas das Certeiras do dia">
    <p className="text-xs text-muted-foreground">Todos os dias desde o início, só palpites já conferidos. Lucro em unidades apostando 1 em cada palpite (ex.: 1 unidade = R$ 10).</p>
    {q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Conferindo os dias anteriores…</p>
      : resumo[0]!.resolvidos === 0 ? <p className="mt-2 text-sm text-muted-foreground">Ainda sem palpites conferidos. As estatísticas aparecem depois dos primeiros jogos.</p>
      : <>
        <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm">
          <thead className="text-xs text-muted-foreground"><tr><th className="py-2 pr-3"></th><th className="pr-3 text-right">Palpites</th><th className="pr-3 text-right">Acerto</th><th className="pr-3 text-right">Chance prometida</th><th className="pr-3 text-right">Odd média</th><th className="pr-3 text-right">Lucro</th><th className="text-right">ROI</th></tr></thead>
          <tbody>{resumo.map((r) => <tr key={r.nome} className="border-t border-border text-foreground">
            <td className="py-2 pr-3 font-medium">{r.nome}</td>
            <td className="pr-3 text-right">{r.ganhou}/{r.resolvidos}</td>
            <td className={`pr-3 text-right font-semibold ${r.resolvidos && r.acerto >= r.chanceMedia - 3 ? "text-primary" : r.resolvidos ? "text-destructive" : ""}`}>{r.resolvidos ? `${r.acerto.toFixed(1).replace(".", ",")}%` : "—"}</td>
            <td className="pr-3 text-right">{r.resolvidos ? `${r.chanceMedia.toFixed(1).replace(".", ",")}%` : "—"}</td>
            <td className="pr-3 text-right">{r.resolvidos ? odd(r.oddMedia) : "—"}</td>
            <td className={`pr-3 text-right font-semibold ${r.lucro > 0 ? "text-primary" : r.lucro < 0 ? "text-destructive" : ""}`}>{r.resolvidos ? un(r.lucro) : "—"}</td>
            <td className={`text-right ${r.roi > 0 ? "text-primary" : r.roi < 0 ? "text-destructive" : ""}`}>{r.resolvidos ? `${r.roi > 0 ? "+" : ""}${r.roi.toFixed(1).replace(".", ",")}%` : "—"}</td>
          </tr>)}</tbody>
        </table></div>
        <p className="mt-2 text-xs text-muted-foreground">Acerto em verde = o app está acertando perto do que promete (ou mais). Com odd ~1,55, é preciso acertar uns 65% para empatar. {resumo[0]!.resolvidos < 60 ? "Com menos de 60 palpites conferidos, ainda pode ser sorte." : ""}</p>
        <h3 className="mt-4 text-sm font-semibold text-foreground">Dia a dia</h3>
        <ul className="mt-1 divide-y divide-border">{dias.map((d) => { const r = resumoPalpitesDia(d.palpites)[0]!; const pend = d.palpites.filter((p) => p.resultado === null).length;
          return <li key={d.data} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
            <Link to="/" search={{ aba: "dia", data: d.data }} className="text-accent underline">{dataBR(d.data)}</Link>
            <span className="text-foreground">{r.resolvidos ? `${r.ganhou} de ${r.resolvidos} bateram` : "aguardando"}{pend && r.resolvidos ? ` · ${pend} aguardando` : ""}{r.resolvidos ? <span className={`ml-2 font-semibold ${r.lucro > 0 ? "text-primary" : r.lucro < 0 ? "text-destructive" : ""}`}>{un(r.lucro)}</span> : null}</span>
          </li>; })}</ul>
      </>}
  </section>;
}
