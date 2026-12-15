import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { useCupom } from "@/lib/cupom";
import { historicoTres, tresMultiplas, type PalpiteDiaConferido, type ResultadoDia } from "@/lib/palpites-dia.functions";
import { cenarioTres, resumoTres, CHANCE_PERNA_ALTA, CHANCE_PERNA_TRES, ODD_MAX_ALTA, ODD_MAX_TRES, ODD_MIN_ALTA, ODD_MIN_TRES } from "@/lib/palpites-dia";
import { linkEvento99 } from "@/lib/odds-99play";
import { emReais } from "@/lib/apostas";

const hojeBRT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");
const num = (n: number) => String(n).replace(".", ",");
const un = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(2).replace(".", ",")} un. (${emReais(n)})`;
const dataBR = (d: string) => d.split("-").reverse().join("/");

function Selo({ r }: { r: ResultadoDia }) {
  if (!r) return <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">aguardando</span>;
  const cor = r === "ganhou" ? "bg-primary/20 text-primary" : r === "perdeu" ? "bg-destructive/20 text-destructive" : "bg-muted text-muted-foreground";
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${cor}`}>{r === "ganhou" ? "✓ bateu" : r === "perdeu" ? "✗ perdeu" : "anulada"}</span>;
}

/** Aba "💰 3 Múltiplas" (pedido do usuário em 15/12/2026): três múltiplas de odd 1,75+ por dia, futebol e NBA. */
export function TresMultiplas() {
  const { userId, carregando } = useContaApostas();
  const [data, setData] = useState(hojeBRT());
  const ler = useServerFn(tresMultiplas);
  const q = useQuery({ queryKey: ["mult3", data, userId], queryFn: () => ler({ data: { data } }), enabled: !!userId, refetchInterval: 2 * 60_000 });
  const cupom = useCupom();
  const navegar = useNavigate();
  const levar = (p: PalpiteDiaConferido) => {
    cupom.adicionar(p.pernas.map((x) => ({ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) })));
    void navegar({ to: "/apostas" });
  };
  const lista = q.data?.multiplas ?? [];
  const cen = cenarioTres(lista);
  const resolvidas = lista.filter((p) => p.resultado === "ganhou" || p.resultado === "perdeu");
  const lucroDia = resolvidas.reduce((s, p) => s + (p.resultado === "ganhou" ? p.odd - 1 : -1), 0);
  return <div>
    <p className="mb-2 text-center text-muted-foreground"><strong className="text-foreground">3 múltiplas por dia</strong>, futebol e NBA juntos, cada uma com odd total entre <strong className="text-foreground">{num(ODD_MIN_TRES)} e {num(ODD_MAX_TRES)}</strong>, de 2 ou 3 jogos, <strong className="text-foreground">sem repetir jogo</strong> entre elas.</p>
    <p className="mb-4 text-center text-xs text-muted-foreground">Com odd 1,75 ou mais, <strong>acertar 2 das 3 já fecha o dia no lucro</strong> (apostando o mesmo valor em cada). Cada perna precisa de chance {CHANCE_PERNA_TRES}%+ (corrigida pelo histórico) e valor (EV 5%+); valem os mesmos filtros das Certeiras (Pinnacle e mercados pausados). As múltiplas ficam fixas depois de saírem.</p>
    <div className="mb-4 flex items-center justify-center gap-2">
      <label className="text-xs text-muted-foreground">Data <Input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} className="inline-block w-auto" /></label>
      {data !== hojeBRT() && <Button size="sm" variant="outline" onClick={() => setData(hojeBRT())}>Hoje</Button>}
    </div>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="space-y-2 text-center"><p className="text-sm text-muted-foreground">Entre na sua conta para ver as 3 múltiplas (usa as odds da 99play).</p><EntrarApostas /></div>
      : q.isLoading ? <p className="animate-pulse text-center text-sm text-muted-foreground">Cruzando futebol, NBA e as odds da 99play… na primeira vez do dia pode levar até um minuto.</p>
      : q.isError ? <p className="text-center text-sm text-destructive">Não foi possível montar as múltiplas agora. Tente de novo em alguns minutos.</p>
      : <>
        {q.data?.aviso && <p className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">{q.data.aviso}</p>}
        {cen && <section className="mb-4 rounded-xl border-2 border-primary/50 bg-card p-4 text-sm">
          <h3 className="font-semibold text-foreground">Cenário do dia (1 unidade em cada)</h3>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div><p className="text-xs text-muted-foreground">Fechar no lucro</p><p className="text-lg font-semibold text-primary">{num(cen.chanceLucro)}%</p></div>
            <div><p className="text-xs text-muted-foreground">Perder as {lista.length}</p><p className="text-lg font-semibold text-destructive">{num(cen.chancePerderTudo)}%</p></div>
            <div><p className="text-xs text-muted-foreground">Lucro esperado</p><p className={`text-lg font-semibold ${cen.lucroEsperado >= 0 ? "text-primary" : "text-destructive"}`}>{cen.lucroEsperado > 0 ? "+" : ""}{num(cen.lucroEsperado)} un.</p></div>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">Pelas chances do app, como se os jogos fossem independentes. É uma estimativa, não garantia.</p>
        </section>}
        {lista.length === 0 ? <p className="text-center text-sm text-muted-foreground">Nenhuma múltipla nesta data.</p>
          : <div className="space-y-3">{lista.map((p, i) => <CartaoMultipla key={i} p={p} titulo={`Múltipla ${i + 1}`} levar={levar} />)}</div>}
        <section className="mt-6">
          <h3 className="mb-1 text-center font-semibold text-foreground">🚀 Múltipla odd 7,5+ · 3 jogos</h3>
          <p className="mb-3 text-center text-xs text-muted-foreground">Aposta à parte, para buscar um ganho maior: 3 jogos diferentes, odd total de {num(ODD_MIN_ALTA)} a {num(ODD_MAX_ALTA)}, cada palpite com chance {CHANCE_PERNA_ALTA}%+, valor (EV 5%+) e odd 1,60–3,50; usa jogos fora das 3 múltiplas quando dá. Bate bem menos vezes: aposte um valor menor (meia unidade ou menos).</p>
          {q.data?.alta ? <CartaoMultipla p={q.data.alta} titulo="Odd alta" levar={levar} /> : <p className="text-center text-sm text-muted-foreground">{q.data?.avisoAlta ?? "Nenhuma múltipla de odd 7,5+ nesta data."}</p>}
        </section>
        {resolvidas.length > 0 && <p className="mt-4 text-center text-sm text-muted-foreground">Nesta data: <strong className="text-foreground">{resolvidas.filter((p) => p.resultado === "ganhou").length} de {resolvidas.length}</strong> bateram · <strong className={lucroDia >= 0 ? "text-primary" : "text-destructive"}>{un(Math.round(lucroDia * 100) / 100)}</strong></p>}
        <HistoricoTres />
        <p className="mt-4 text-center text-xs text-muted-foreground">Odds lidas da 99play na hora em que a múltipla saiu: confira na casa antes de apostar. Sem garantia de acerto.</p>
      </>}
  </div>;
}

function CartaoMultipla({ p, titulo, levar }: { p: PalpiteDiaConferido; titulo: string; levar: (p: PalpiteDiaConferido) => void }) {
  return <article className={`rounded-xl border-2 p-4 ${p.resultado === "ganhou" ? "border-primary/70" : p.resultado === "perdeu" ? "border-destructive/60" : "border-border"} bg-card`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-foreground">{titulo} · {p.pernas.length} jogos · odd <span className="text-primary">{odd(p.odd)}</span></h3>
              <span className="flex items-center gap-2"><Prob prob={Math.round(p.chance)} /><Selo r={p.resultado} /></span>
            </div>
            <ul className="mt-2 divide-y divide-border">{p.pernas.map((x) => <li key={`${x.esporte}-${x.fixture}-${x.mercado}`} className="py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-foreground">{x.esporte === "nba" ? "🏀" : "⚽"} <strong>{x.mercado}</strong></span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">odd {odd(x.odd)} · {Math.round(x.chance)}%<Selo r={x.resultado} />
                  {x.evento99 && x.resultado === null && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-90">Abrir na 99play ↗</a>}</span>
              </div>
              <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}{x.confronto ? ` · ${x.confronto}` : ""}{x.pinnacle !== undefined ? ` · Pinnacle ${num(x.pinnacle)}%` : ""}</p>
            </li>)}</ul>
            {p.resultado === null && p.pernas.every((x) => Date.parse(x.hora) > Date.now()) && <Button size="sm" variant="outline" className="mt-2" onClick={() => levar(p)}>Levar para o cupom e registrar</Button>}
          </article>;
}

function HistoricoTres() {
  const ler = useServerFn(historicoTres);
  const q = useQuery({ queryKey: ["mult3", "historico"], queryFn: () => ler(), refetchInterval: 5 * 60_000 });
  if (!q.data?.dias.length) return null;
  const r = resumoTres(q.data.dias);
  if (!r.resolvidas && !q.data.dias.some((d) => d.alta?.resultado)) return null;
  return <section className="mt-6 rounded-xl border border-border bg-card p-4 text-sm">
    <h3 className="font-semibold text-foreground">📊 Histórico das 3 múltiplas</h3>
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div><p className="text-xs text-muted-foreground">Múltiplas que bateram</p><p className="font-semibold text-foreground">{r.ganhas}/{r.resolvidas} ({r.acerto === null ? "—" : `${num(r.acerto)}%`})</p></div>
      <div><p className="text-xs text-muted-foreground">Lucro (1 un. = R$ 25)</p><p className={`font-semibold ${r.lucro >= 0 ? "text-primary" : "text-destructive"}`}>{un(r.lucro)}</p></div>
      <div><p className="text-xs text-muted-foreground">Dias no lucro</p><p className="font-semibold text-foreground">{r.diasLucro} de {r.diasFechados}</p></div>
      <div><p className="text-xs text-muted-foreground">Pior dia</p><p className="font-semibold text-destructive">{r.piorDia ? un(r.piorDia) : "—"}</p></div>
    </div>
    <ul className="mt-3 divide-y divide-border">{q.data.dias.map((d) => { const rs = d.multiplas.filter((m) => m.resultado === "ganhou" || m.resultado === "perdeu"); const l = rs.reduce((s, m) => s + (m.resultado === "ganhou" ? m.odd - 1 : -1), 0); return (
      <li key={d.data} className="flex items-center justify-between py-1.5 text-xs"><span className="text-foreground">{dataBR(d.data)}</span>
        <span className="text-muted-foreground">{rs.length ? <>{rs.filter((m) => m.resultado === "ganhou").length}/{rs.length} · <span className={l >= 0 ? "text-primary" : "text-destructive"}>{un(Math.round(l * 100) / 100)}</span></> : "aguardando"}</span></li>); })}</ul>
    {(() => { const as = q.data.dias.flatMap((d) => d.alta && (d.alta.resultado === "ganhou" || d.alta.resultado === "perdeu") ? [d.alta] : []); if (!as.length) return null; const l = as.reduce((t, m) => t + (m.resultado === "ganhou" ? m.odd - 1 : -1), 0);
      return <p className="mt-3 text-xs text-muted-foreground">🚀 Odd 7,5+: <strong className="text-foreground">{as.filter((m) => m.resultado === "ganhou").length} de {as.length}</strong> bateram · <span className={l >= 0 ? "text-primary" : "text-destructive"}>{un(Math.round(l * 100) / 100)}</span></p>; })()}
    {r.resolvidas < 60 && <p className="mt-2 text-[11px] text-muted-foreground">Com menos de 60 múltiplas conferidas, o resultado ainda pode ser sorte.</p>}
  </section>;
}
