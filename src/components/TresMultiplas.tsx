import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { useCupom } from "@/lib/cupom";
import { historicoTres, tresMultiplas, type EspelhoConferido, type PalpiteDiaConferido, type ResultadoDia, type Travas } from "@/lib/palpites-dia.functions";
import { cenarioCobertura, cenarioCruzadas, type ProtecaoCruzada, cenarioDuplas, cenarioEspelho, pernaQueFalta, resumoEspelho, travarLucro, duplasDaMultipla, maxRecuperar, valoresCobertura, type CoberturaAlta, cenarioTres, resumoTres, CHANCE_PERNA_ALTA, CHANCE_PERNA_TRES, ODD_MAX_ALTA, ODD_MAX_TRES, ODD_MIN_ALTA, ODD_MIN_TRES } from "@/lib/palpites-dia";
import { linkEvento99 } from "@/lib/odds-99play";
import { SeloVelvet, useOddsVelvet } from "@/components/OddVelvet";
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
      : !userId ? <div className="space-y-2 text-center"><p className="text-sm text-muted-foreground">Entre na sua conta para ver a Múltipla da esperança (usa as odds da 99play).</p><EntrarApostas /></div>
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
          {q.data?.alta ? <>{q.data.alta.casa && q.data.alta.casa !== "99play" && <p className="mb-1 text-center text-xs font-semibold text-emerald-300">🏠 Faça esta múltipla na {q.data.alta.casa === "1win" ? "1win" : "Velvet Spin"}: lá as três pernas juntas dão a maior chance para a odd 7,5+.</p>}<CartaoMultipla p={q.data.alta} titulo={`Odd alta${q.data.alta.casa && q.data.alta.casa !== "99play" ? ` · ${q.data.alta.casa}` : ""}`} levar={levar} /><CoberturaMultipla alta={q.data.alta} coberturas={q.data.coberturas} espelho={q.data.espelho} cruzadas={q.data.cruzadas ?? []} travaPrincipal={q.data.travas.alta} travaEspelho={q.data.travas.espelho} levar={levar} /></> : <p className="text-center text-sm text-muted-foreground">{q.data?.avisoAlta ?? "Nenhuma múltipla de odd 7,5+ nesta data."}</p>}
        </section>
        <section className="mt-6">
          <h3 className="mb-1 text-center font-semibold text-foreground">📈 Múltipla odd 7,5+ só pelas odds · 3 jogos</h3>
          <p className="mb-3 text-center text-xs text-muted-foreground">Sem as estatísticas do app: a chance de cada palpite vem só das odds (Pinnacle sem margem quando ela tem o mercado; senão a odd da 99play sem a margem, dividida com o lado oposto). 3 jogos diferentes, odd 1,80–3,20 cada, total de {num(ODD_MIN_ALTA)} a {num(ODD_MAX_ALTA)}, a maior chance pelo mercado; usa jogos fora das outras múltiplas quando dá. Pelas odds, a aposta não tem valor (a casa fica com a margem): serve para comparar com a do app.</p>
          {q.data?.altaOdds ? <><CartaoMultipla p={q.data.altaOdds} titulo="Pelas odds" levar={levar} /><CoberturaMultipla alta={q.data.altaOdds} coberturas={q.data.coberturasOdds} espelho={q.data.espelhoOdds} travaPrincipal={q.data.travas.altaOdds} travaEspelho={q.data.travas.espelhoOdds} levar={levar} comValor={false} /></> : <p className="text-center text-sm text-muted-foreground">{q.data?.avisoAltaOdds ?? "Nenhuma múltipla só pelas odds nesta data."}</p>}
        </section>
        {resolvidas.length > 0 && <p className="mt-4 text-center text-sm text-muted-foreground">Nesta data: <strong className="text-foreground">{resolvidas.filter((p) => p.resultado === "ganhou").length} de {resolvidas.length}</strong> bateram · <strong className={lucroDia >= 0 ? "text-primary" : "text-destructive"}>{un(Math.round(lucroDia * 100) / 100)}</strong></p>}
        <HistoricoTres />
        <p className="mt-4 text-center text-xs text-muted-foreground">Odds lidas da 99play na hora em que a múltipla saiu: confira na casa antes de apostar. Sem garantia de acerto.</p>
      </>}
  </div>;
}

function CartaoMultipla({ p, titulo, levar }: { p: PalpiteDiaConferido; titulo: string; levar: (p: PalpiteDiaConferido) => void }) {
  const velvet = useOddsVelvet(p.pernas.filter((x) => x.resultado === null));
  return <article className={`rounded-xl border-2 p-4 ${p.resultado === "ganhou" ? "border-primary/70" : p.resultado === "perdeu" ? "border-destructive/60" : "border-border"} bg-card`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-foreground">{titulo} · {p.pernas.length} jogos · odd <span className="text-primary">{odd(p.odd)}</span></h3>
              <span className="flex items-center gap-2"><Prob prob={Math.round(p.chance)} /><Selo r={p.resultado} /></span>
            </div>
            <ul className="mt-2 divide-y divide-border">{p.pernas.map((x) => <li key={`${x.esporte}-${x.fixture}-${x.mercado}`} className="py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-foreground">{x.esporte === "nba" ? "🏀" : "⚽"} <strong>{x.mercado}</strong></span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">odd {odd(x.odd)}{x.resultado === null && <SeloVelvet odd99={x.odd} velvet={velvet(x)} />} · {Math.round(x.chance)}%<Selo r={x.resultado} />
                  {x.evento99 && x.resultado === null && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-90">Abrir na 99play ↗</a>}</span>
              </div>
              <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}{x.confronto ? ` · ${x.confronto}` : ""}{x.pinnacle !== undefined ? ` · Pinnacle ${num(x.pinnacle)}%` : ""}</p>
            </li>)}</ul>
            {p.resultado === null && p.pernas.every((x) => Date.parse(x.hora) > Date.now()) && <Button size="sm" variant="outline" className="mt-2" onClick={() => levar(p)}>Levar para o cupom e registrar</Button>}
          </article>;
}

const reais = (n: number) => `R$ ${n.toFixed(2).replace(".", ",")}`;

/** Cobertura da múltipla odd 7,5+ (pedido do usuário, 15/12/2026): duplas "2 de 3" ou apostas no lado contrário. */
type Trava = NonNullable<Travas["alta"]>;
function CoberturaMultipla({ alta, coberturas, espelho, travaPrincipal, travaEspelho, levar, comValor = true, cruzadas = [] }: { alta: PalpiteDiaConferido; coberturas: CoberturaAlta[]; espelho: EspelhoConferido | null; cruzadas?: ProtecaoCruzada[];
  travaPrincipal?: Trava | undefined; travaEspelho?: Trava | undefined; levar: (p: PalpiteDiaConferido) => void; comValor?: boolean }) {
  const [principal, setPrincipal] = useState(12.5);
  const [modo, setModo] = useState<"duplas" | "contrario" | "espelho" | "cruzada">("duplas");
  const [empata, setEmpata] = useState(false);
  const [recuperar, setRecuperar] = useState(0.5);
  const duplas = duplasDaMultipla(alta);
  const odds = modo === "duplas" ? duplas.map((d) => d.odd) : modo === "cruzada" ? cruzadas.map((c) => c.odd) : coberturas.map((c) => c.aposta.odd);
  const opcoes = [0.25, 0.5, 0.75, 1].filter((x) => x <= maxRecuperar(odds) + 1e-9);
  const rec = opcoes.length ? (opcoes.includes(recuperar) ? recuperar : opcoes[opcoes.length - 1]!) : 0;
  const valores = (odds.length ? valoresCobertura(principal, odds, rec) : null) ?? odds.map(() => 0);
  const sem = cenarioCobertura(alta, principal, []);
  const valorEspelho = espelho ? Math.round((empata ? principal / (espelho.odd - 1) : principal) * 100) / 100 : 0;
  const com = modo === "espelho" && espelho ? cenarioEspelho(alta, espelho, principal, valorEspelho)
    : modo === "cruzada"
    ? cenarioCruzadas(alta, principal, cruzadas.map((c, i) => ({ vira: c.vira, segura: c.segura, odd: c.odd, valor: valores[i]!, chanceContrario: c.contrario.chance, chanceSegura: c.linhaSegura.chance,
        contrarioTotal: !coberturas.some((x) => x.perna === alta.pernas[c.vira]?.mercado && x.tipo === "parcial") })))
    : modo === "duplas"
    ? cenarioDuplas(alta, principal, duplas.map((d, i) => ({ ...d, valor: valores[i]! })))
    : cenarioCobertura(alta, principal, coberturas.map((c, i) => ({ perna: c.perna, tipo: c.tipo, odd: c.aposta.odd, chance: c.aposta.chance, valor: valores[i]! })));
  const aberta = alta.resultado === null && alta.pernas.every((x) => Date.parse(x.hora) > Date.now());
  const verde = (n: number) => (n >= 0 ? "text-primary" : "text-destructive");
  return <div className="mt-3 rounded-xl border border-border bg-card p-4 text-sm">
    <h4 className="font-semibold text-foreground">🛡️ Cobertura para diminuir a perda</h4>
    <div className="mt-2 flex flex-wrap gap-2">
      <Button size="sm" variant={modo === "duplas" ? "default" : "outline"} onClick={() => setModo("duplas")}>🔁 Duplas (2 de 3){comValor ? " · recomendado" : ""}</Button>
      <Button size="sm" variant={modo === "contrario" ? "default" : "outline"} onClick={() => setModo("contrario")}>↩️ Lado contrário</Button>
      {espelho && <Button size="sm" variant={modo === "espelho" ? "default" : "outline"} onClick={() => setModo("espelho")}>🪞 Múltipla espelho</Button>}
      {cruzadas.length > 0 && <Button size="sm" variant={modo === "cruzada" ? "default" : "outline"} onClick={() => setModo("cruzada")}>🔀 Contrário + linha segura</Button>}
    </div>
    <p className="mt-2 text-xs text-muted-foreground">{modo === "cruzada"
      ? "Uma dupla por jogo: o lado contrário daquele palpite + a linha mais segura de outro jogo da múltipla (ela ganha sempre que o palpite original ganha, e mais vezes). Se cair um jogo, a dupla dele paga se a linha segura do outro bater. Usa as odds da 99play."
      : modo === "espelho"
      ? "Uma segunda múltipla com os mesmos 3 jogos: num deles o lado contrário e, nos outros, uma linha mais segura (que ganha sempre que a da múltipla ganha, e mais vezes). O jogo virado divide os resultados: se os outros dois baterem, uma das duas múltiplas paga. Só perde tudo quando falha um dos jogos de linha mais segura. O app prefere virar o jogo que começa por último: aí, quando ele começar, você já sabe se está garantido; e, se só a principal ou só o espelho seguir vivo, aparece o “Travar o lucro”."
      : modo === "duplas"
      ? `Três duplas com os mesmos jogos da múltipla (1+2, 1+3, 2+3). Se cair 1 jogo, a dupla dos outros dois paga e devolve parte do que você apostou; se baterem os 3, as duplas também pagam. ${comValor ? "Como os palpites têm valor, as duplas também têm: a cobertura aumenta o lucro esperado." : "Aqui as chances vêm só das odds, então as duplas também pagam a margem da casa."} Só não salva quando caem 2 ou 3 jogos.`
      : "Uma aposta simples por jogo, no mesmo jogo, que ganha quando aquele palpite perde (total = sempre que ele perde; parcial = só em parte dos casos). Salva também quando caem 2 ou 3 jogos, mas é o lado sem valor: custa caro e diminui o lucro esperado."}</p>
    <div className="mt-3 flex flex-wrap items-end gap-3">
      <label className="text-xs text-muted-foreground">Aposta na múltipla (R$)<Input type="number" min={1} step={0.5} value={principal} onChange={(e) => setPrincipal(Math.max(0, Number(e.target.value) || 0))} className="mt-1 w-28" /></label>
      {modo === "espelho" && <div className="text-xs text-muted-foreground">Valor no espelho
        <div className="mt-1 flex gap-1"><Button size="sm" variant={!empata ? "default" : "outline"} onClick={() => setEmpata(false)}>Mesmo valor</Button><Button size="sm" variant={empata ? "default" : "outline"} onClick={() => setEmpata(true)}>Espelho empata o dia</Button></div>
      </div>}
      {modo !== "espelho" && opcoes.length > 0 && <div className="text-xs text-muted-foreground">Se cair 1 jogo, devolver do total apostado
        <div className="mt-1 flex gap-1">{opcoes.map((o) => <Button key={o} size="sm" variant={o === rec ? "default" : "outline"} onClick={() => setRecuperar(o)}>{Math.round(o * 100)}%</Button>)}</div>
      </div>}
    </div>
    {modo === "espelho" && espelho ? <div className="mt-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-foreground">Espelho · odd <strong className="text-primary">{odd(espelho.odd)}</strong> · {num(espelho.chance)}%</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">apostar <strong className="text-foreground">{reais(valorEspelho)}</strong>
          {aberta && <Button size="sm" variant="outline" onClick={() => levar({ ...alta, tipo: "multipla", pernas: espelho.pernas.map((x) => ({ ...x, resultado: null })), odd: espelho.odd, chance: espelho.chance })}>Levar para o cupom</Button>}</span>
      </div>
      <ul className="mt-2 space-y-1 text-xs">{espelho.pernas.map((x, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-foreground">{x.esporte === "nba" ? "🏀" : "⚽"} <strong>{x.mercado}</strong> <span className={`ml-1 rounded px-1.5 py-0.5 text-[11px] ${i === espelho.virada ? "bg-amber-500/20 text-amber-200" : "bg-primary/20 text-primary"}`}>{i === espelho.virada ? "lado contrário" : "linha mais segura"}</span></span>
        <span className="flex items-center gap-2 text-muted-foreground">odd {odd(x.odd)} · {Math.round(x.chance)}%{x.evento99 && aberta && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-90">99play ↗</a>}</span>
        <span className="w-full text-muted-foreground">no lugar de “{alta.pernas[i]?.mercado}” · {x.jogo}</span>
      </li>)}</ul>
    </div>
    : modo === "cruzada" ? <ul className="mt-3 divide-y divide-border">{cruzadas.map((c, i) => { const ps = [c.contrario, c.linhaSegura]; return <li key={i} className="py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-foreground">Protege o jogo {c.vira + 1} · odd <strong className="text-primary">{odd(c.odd)}</strong> · {num(c.chance)}%</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">apostar <strong className="text-foreground">{reais(valores[i]!)}</strong>
          {aberta && <Button size="sm" variant="outline" onClick={() => levar({ ...alta, tipo: "multipla", pernas: ps.map((x) => ({ ...x, resultado: null })), odd: c.odd, chance: c.chance })}>Levar para o cupom</Button>}</span>
      </div>
      <p className="text-xs text-muted-foreground">{c.contrario.esporte === "nba" ? "🏀" : "⚽"} <strong className="text-amber-200">{c.contrario.mercado}</strong> <span className="text-muted-foreground">(contrário de “{alta.pernas[c.vira]?.mercado}”)</span></p>
      <p className="text-xs text-muted-foreground">+ {c.linhaSegura.esporte === "nba" ? "🏀" : "⚽"} <strong className="text-primary">{c.linhaSegura.mercado}</strong> <span>(mais segura que “{alta.pernas[c.segura]?.mercado}”, {Math.round(c.linhaSegura.chance)}%)</span></p>
    </li>; })}</ul>
    : modo === "duplas" ? <ul className="mt-3 divide-y divide-border">{duplas.map((d, i) => { const ps = d.pernas.map((k) => alta.pernas[k]!); return <li key={i} className="py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-foreground">Dupla {d.pernas[0] + 1}+{d.pernas[1] + 1} · odd <strong className="text-primary">{odd(d.odd)}</strong></span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">apostar <strong className="text-foreground">{reais(valores[i]!)}</strong>
          {aberta && <Button size="sm" variant="outline" onClick={() => levar({ ...alta, tipo: "multipla", pernas: ps, odd: d.odd, chance: Math.round(ps.reduce((t, x) => t * x.chance / 100, 1) * 1000) / 10 })}>Levar para o cupom</Button>}</span>
      </div>
      <p className="text-xs text-muted-foreground">{ps.map((x) => `${x.esporte === "nba" ? "🏀" : "⚽"} ${x.mercado}`).join(" + ")}</p>
    </li>; })}</ul>
    : !coberturas.length ? <p className="mt-3 text-xs text-muted-foreground">Sem cobertura pelo lado contrário: a 99play não tem, nesses jogos, mercado com odd que ganhe quando um palpite da múltipla perde.</p>
    : <ul className="mt-3 divide-y divide-border">{coberturas.map((c, i) => <li key={i} className="py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-foreground">{c.esporte === "nba" ? "🏀" : "⚽"} <strong>{c.aposta.mercado}</strong> <span className={`ml-1 rounded px-1.5 py-0.5 text-[11px] ${c.tipo === "total" ? "bg-primary/20 text-primary" : "bg-amber-500/20 text-amber-200"}`}>cobre {c.tipo}</span></span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">odd {odd(c.aposta.odd)} · apostar <strong className="text-foreground">{reais(valores[i]!)}</strong>
          {c.aposta.evento99 && aberta && <a href={linkEvento99(c.aposta.evento99)} target="_blank" rel="noreferrer" className="rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-90">Abrir na 99play ↗</a>}</span>
      </div>
      <p className="text-xs text-muted-foreground">{c.jogo} · protege “{c.perna}”</p>
    </li>)}</ul>}
    {modo === "contrario" && coberturas.length > 0 && coberturas.length < alta.pernas.length && <p className="mt-1 text-xs text-muted-foreground">{alta.pernas.length - coberturas.length} jogo(s) ficaram sem cobertura (sem mercado na 99play que ganhe quando o palpite perde).</p>}
    <Travar alta={alta} espelho={modo === "espelho" ? espelho : null} principal={principal} valorEspelho={modo === "espelho" ? valorEspelho : 0} gasto={principal + (modo === "espelho" ? valorEspelho : 0)}
      travaPrincipal={travaPrincipal} travaEspelho={modo === "espelho" ? travaEspelho : undefined} />
    {modo === "espelho" && "chanceEspelho" in com && typeof com.chanceEspelho === "number" && <p className="mt-2 text-xs text-muted-foreground">Chance de a principal pagar: <strong className="text-foreground">{num(alta.chance)}%</strong> · de só o espelho pagar: <strong className="text-foreground">{num(com.chanceEspelho)}%</strong>.</p>}
    {(modo !== "contrario" || coberturas.length > 0) && <table className="mt-3 w-full text-xs">
      <thead><tr className="text-muted-foreground"><th className="text-left font-normal"></th><th className="text-right font-normal">Só a múltipla</th><th className="text-right font-normal">Com cobertura</th></tr></thead>
      <tbody className="text-foreground">
        <tr><td className="py-0.5">Total apostado</td><td className="text-right">{reais(sem.gasto)}</td><td className="text-right">{reais(com.gasto)}</td></tr>
        <tr><td className="py-0.5">Lucro se baterem os 3</td><td className="text-right text-primary">{reais(sem.seTudoBater)}</td><td className={`text-right ${verde(com.seTudoBater)}`}>{reais(com.seTudoBater)}</td></tr>
        <tr><td className="py-0.5">Chance de perder tudo</td><td className="text-right">{num(sem.chancePerderTudo)}%</td><td className="text-right">{num(com.chancePerderTudo)}%</td></tr>
        <tr><td className="py-0.5">Chance de terminar no prejuízo</td><td className="text-right">{num(sem.chancePrejuizo)}%</td><td className="text-right">{num(com.chancePrejuizo)}%</td></tr>
        <tr><td className="py-0.5">Pior resultado</td><td className="text-right text-destructive">{reais(sem.pior)}</td><td className="text-right text-destructive">{reais(com.pior)}</td></tr>
        <tr><td className="py-0.5">Lucro esperado</td><td className={`text-right ${verde(sem.lucroEsperado)}`}>{reais(sem.lucroEsperado)}</td><td className={`text-right ${verde(com.lucroEsperado)}`}>{reais(com.lucroEsperado)}</td></tr>
      </tbody>
    </table>}
    <p className="mt-2 text-[11px] text-muted-foreground">Pelas chances do app, como se os jogos fossem independentes. Confira as odds na 99play antes de apostar.</p>
  </div>;
}

/** "🔒 Travar o lucro": quando só falta um jogo, quanto apostar no lado contrário para garantir o resultado. */
function Travar({ alta, espelho, principal, valorEspelho, gasto, travaPrincipal, travaEspelho }: { alta: PalpiteDiaConferido; espelho: EspelhoConferido | null; principal: number; valorEspelho: number; gasto: number;
  travaPrincipal?: Trava | undefined; travaEspelho?: Trava | undefined }) {
  const fP = pernaQueFalta(alta.pernas), fE = espelho ? pernaQueFalta(espelho.pernas) : null;
  // As duas vivas no mesmo jogo, que é o virado: uma das duas paga com certeza.
  if (fP && fE && fP.fixture === fE.fixture && fP.esporte === fE.esporte && espelho && espelho.pernas[espelho.virada]?.fixture === fP.fixture) {
    return <p className="mt-3 rounded-lg border border-primary/60 bg-primary/10 p-3 text-xs text-foreground">✅ <strong>Uma das duas paga com certeza</strong>: só falta {fP.jogo}. Se der “{fP.mercado}”, a principal paga ({reais(principal * alta.odd - gasto)} de lucro no dia); se der “{fE.mercado}”, o espelho paga ({reais(valorEspelho * espelho.odd - gasto)}). Não precisa travar.</p>;
  }
  const linhas: { nome: string; retorno: number; t: Trava }[] = [];
  if (fP && travaPrincipal) linhas.push({ nome: "a principal", retorno: principal * alta.odd, t: travaPrincipal });
  if (fE && travaEspelho && espelho) linhas.push({ nome: "o espelho", retorno: valorEspelho * espelho.odd, t: travaEspelho });
  if (!linhas.length) return null;
  return <div className="mt-3 rounded-lg border border-primary/60 bg-primary/10 p-3 text-xs">
    {linhas.map(({ nome, retorno, t }) => { const r = travarLucro(retorno, gasto, t.contrario.odd); return <div key={nome} className="space-y-1">
      <p className="text-foreground">🔒 <strong>Travar o lucro:</strong> só falta “{t.perna}” para {nome} pagar {reais(retorno)}. Apostando <strong>{reais(r.aposta)}</strong> em “{t.contrario.mercado}” (odd {odd(t.contrario.odd)}), o dia fecha em <strong className={r.lucro >= 0 ? "text-primary" : "text-destructive"}>{reais(r.lucro)}</strong> com qualquer resultado.</p>
      {t.contrario.evento99 && <a href={linkEvento99(t.contrario.evento99)} target="_blank" rel="noreferrer" className="inline-block rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-90">Abrir na 99play ↗</a>}
      <p className="text-muted-foreground">Ou deixe correr: ganha {reais(retorno - gasto)} se “{t.perna}” bater e perde {reais(gasto)} se não. A odd do contrário muda até o jogo começar: confira antes.</p>
    </div>; })}
  </div>;
}

function HistoricoTres() {
  const ler = useServerFn(historicoTres);
  const q = useQuery({ queryKey: ["mult3", "historico"], queryFn: () => ler(), refetchInterval: 5 * 60_000 });
  if (!q.data?.dias.length) return null;
  const r = resumoTres(q.data.dias);
  if (!r.resolvidas && !q.data.dias.some((d) => d.alta?.resultado || d.altaOdds?.resultado || d.espelho?.resultado)) return null;
  return <section className="mt-6 rounded-xl border border-border bg-card p-4 text-sm">
    <h3 className="font-semibold text-foreground">📊 Histórico da Múltipla da esperança</h3>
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
    {(() => { const as = q.data.dias.flatMap((d) => d.altaOdds && (d.altaOdds.resultado === "ganhou" || d.altaOdds.resultado === "perdeu") ? [d.altaOdds] : []); if (!as.length) return null; const l = as.reduce((t, m) => t + (m.resultado === "ganhou" ? m.odd - 1 : -1), 0);
      return <p className="mt-1 text-xs text-muted-foreground">📈 Odd 7,5+ só pelas odds: <strong className="text-foreground">{as.filter((m) => m.resultado === "ganhou").length} de {as.length}</strong> bateram · <span className={l >= 0 ? "text-primary" : "text-destructive"}>{un(Math.round(l * 100) / 100)}</span></p>; })()}
    {([["🚀 7,5+", "alta", "espelho"], ["📈 7,5+ só pelas odds", "altaOdds", "espelhoOdds"]] as const).map(([nome, kp, ke]) => {
      const e = resumoEspelho(q.data.dias.map((d) => ({ principal: d[kp], espelho: d[ke] })));
      if (!e.dias) return null;
      const cel = (x: { lucro: number; diasLucro: number; pior: number }) => <><span className={x.lucro >= 0 ? "text-primary" : "text-destructive"}>{un(x.lucro)}</span> · {x.diasLucro}/{e.dias} dias no lucro · pior {un(x.pior)}</>;
      return <div key={kp} className="mt-3 rounded-lg border border-border p-2 text-xs text-muted-foreground">
        <p className="text-foreground">🪞 {nome} com espelho ({e.dias} dias conferidos; principal bateu {e.principalBateu}, espelho {e.espelhoBateu})</p>
        <p>Só a principal (1 un.): {cel(e.soPrincipal)}</p>
        <p>Principal + espelho, mesmo valor: {cel(e.mesmoValor)}</p>
        <p>Principal + espelho que empata o dia: {cel(e.espelhoEmpata)}</p>
      </div>;
    })}
    {r.resolvidas < 60 && <p className="mt-2 text-[11px] text-muted-foreground">Com menos de 60 múltiplas conferidas, o resultado ainda pode ser sorte.</p>}
  </section>;
}
