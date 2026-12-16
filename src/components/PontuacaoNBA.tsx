import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { pontuacaoTimesNBA } from "@/lib/nba.functions";
import { projecaoCompletaNBA, projecaoJogoNBA, projecaoRecenteNBA, type JogoMarca, type PontuacaoTimeNBA } from "@/lib/nba-pontuacao";
import { Prob } from "@/components/Prob";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useContaApostas } from "@/components/ContaApostas";
import { calculadoraDoDiaNBA, desfalquesCalculadoraNBA } from "@/lib/nba-calculadora.functions";

const num = (n: number) => String(n).replace(".", ",");
const dia = (h: string) => new Date(h).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
type Ordem = "maior" | "menor" | "media" | "ritmo" | "nome";
const RITMO = { alto: "rápido", "médio": "médio", baixo: "lento" } as const;
const EFIC = { alto: "eficiente", "médio": "médio", baixo: "fraco" } as const;
const corNivel = (n: "alto" | "médio" | "baixo") => (n === "alto" ? "text-primary" : n === "baixo" ? "text-amber-500" : "text-foreground");

function Marca({ m }: { m: JogoMarca | null }) {
  if (!m) return <span className="text-muted-foreground">—</span>;
  return <><strong className="text-foreground">{m.pontos}</strong><span className="block text-[11px] text-muted-foreground">{m.casa ? "vs" : "@"} {m.adversario} · {dia(m.hora)}</span></>;
}

/** Aba "Pontuação": menor e maior pontuação de cada time da NBA na temporada. */
export function PontuacaoNBA({ data }: { data: string }) {
  const q = useQuery({ queryKey: ["nba", "pontuacao-times"], queryFn: () => pontuacaoTimesNBA(), staleTime: 10 * 60_000 });
  const [ordem, setOrdem] = useState<Ordem>("maior");
  const valor = (t: PontuacaoTimeNBA) => ordem === "maior" ? -(t.maior?.pontos ?? 0) : ordem === "menor" ? (t.menor?.pontos ?? 999) : ordem === "media" ? -t.media : ordem === "ritmo" ? -(t.estilo?.posses ?? 0) : 0;
  const lista = [...(q.data ?? [])].sort((a, b) => valor(a) - valor(b) || a.nome.localeCompare(b.nome));

  return <div className="space-y-4">
  {q.data && q.data.length > 0 && <Calculadora times={q.data} />}
  <JogosDaCalculadora data={data} />
  <section className="rounded-xl border border-border bg-card p-4" aria-label="Pontuação dos times">
    <h2 className="font-semibold text-foreground">Menor e maior pontuação de cada time</h2>
    <p className="text-xs text-muted-foreground">Pontos marcados por cada time nos jogos encerrados desta temporada (regular + playoffs). Embaixo de cada time, o jeito de jogar: ritmo (posses de bola por jogo; rápido = terço mais acelerado da liga, lento = o mais cadenciado), pontos a cada 100 posses e quanto arremessa de 3. Dados da ESPN.</p>
    <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">Ordenar por:
      {([["maior", "Maior"], ["menor", "Menor"], ["media", "Média"], ["ritmo", "Ritmo"], ["nome", "Nome"]] as const).map(([v, n]) =>
        <button key={v} type="button" onClick={() => setOrdem(v)} className={`rounded-md px-2 py-1 font-semibold ${ordem === v ? "bg-primary text-primary-foreground" : "border border-border hover:text-foreground"}`}>{n}</button>)}
    </div>
    {q.isLoading ? <p className="mt-3 animate-pulse text-sm text-muted-foreground">Buscando os jogos dos 30 times…</p>
      : q.isError ? <p role="alert" className="mt-3 text-sm text-destructive">Não foi possível buscar agora. Tente de novo mais tarde.</p>
      : <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm">
        <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3">Time</th><th className="pr-3 text-right">Jogos</th><th className="pr-3 text-right">Menor</th><th className="pr-3 text-right">Maior</th><th className="text-right">Média</th></tr></thead>
        <tbody>{lista.map((t) => <tr key={t.id} className="border-t border-border align-top text-foreground">
          <td className="py-2 pr-3"><span className="flex items-center gap-2">{t.logo && <img src={t.logo} alt="" className="h-5 w-5" />}<span className="font-medium">{t.nome}</span></span>
            {t.estilo && <span className="mt-0.5 block text-[11px] text-muted-foreground">Ritmo <strong className={corNivel(t.estilo.ritmo)}>{RITMO[t.estilo.ritmo]}</strong> ({num(t.estilo.posses)} posses/jogo) · ataque {EFIC[t.estilo.eficiencia]} ({num(t.estilo.pontos100)} pts/100) · {t.estilo.tres}% dos arremessos de 3</span>}</td>
          <td className="py-2 pr-3 text-right text-muted-foreground">{t.jogos}</td>
          <td className="py-2 pr-3 text-right"><Marca m={t.menor} /></td>
          <td className="py-2 pr-3 text-right"><Marca m={t.maior} /></td>
          <td className="py-2 text-right font-semibold">{t.jogos ? num(t.media) : "—"}</td>
        </tr>)}</tbody>
      </table></div>}
  </section>
  </div>;
}

/** Calculadora: total esperado pelo ritmo e pela eficiência dos dois times e a chance de cada linha (curva normal). */
function Calculadora({ times }: { times: PontuacaoTimeNBA[] }) {
  const [casaId, setCasa] = useState(""), [foraId, setFora] = useState(""), [linha, setLinha] = useState("");
  const [linhaC, setLinhaC] = useState(""), [linhaF, setLinhaF] = useState("");
  const lc = Number.parseFloat(linhaC.replace(",", ".")), lf = Number.parseFloat(linhaF.replace(",", "."));
  const ordenados = [...times].sort((a, b) => a.nome.localeCompare(b.nome));
  const casa = times.find((t) => t.id === casaId), fora = times.find((t) => t.id === foraId);
  const l = Number.parseFloat(linha.replace(",", "."));
  const { userId } = useContaApostas();
  const lerDes = useServerFn(desfalquesCalculadoraNBA);
  const par = casa && fora && casa.id !== fora.id;
  // Desfalques do boletim da ESPN (valem para jogo de hoje ou dos próximos 2 dias); precisa estar logado.
  const des = useQuery({ queryKey: ["nba", "calc-desfalques", casaId, foraId], queryFn: () => lerDes({ data: { casaId, foraId } }), enabled: !!userId && !!par, staleTime: 10 * 60_000 });
  const d = des.data;
  const p = casa && fora && par ? projecaoJogoNBA(casa, fora, times, Number.isFinite(l) ? l : undefined, Number.isFinite(lc) ? lc : undefined, Number.isFinite(lf) ? lf : undefined,
    d ? { casa: d.casa.perda, fora: d.fora.perda } : undefined) : null;
  const sel = "w-full rounded-md border border-border bg-background px-2 py-2 text-sm text-foreground";
  return <section className="rounded-xl border-2 border-primary/50 bg-card p-4" aria-label="Calculadora de pontos da partida">
    <h2 className="font-semibold text-foreground">🧮 Calculadora de pontos da partida</h2>
    <p className="text-xs text-muted-foreground">Escolha os dois times e, se quiser, a linha da casa. O app calcula as posses pelo ritmo dos dois, os pontos de cada um pelo ataque contra a defesa do outro, tira os desfalques e mostra a chance de cada linha.</p>
    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
      <label className="text-xs text-muted-foreground">Mandante<select value={casaId} onChange={(e) => setCasa(e.target.value)} className={sel}><option value="">Selecione…</option>{ordenados.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></label>
      <label className="text-xs text-muted-foreground">Visitante<select value={foraId} onChange={(e) => setFora(e.target.value)} className={sel}><option value="">Selecione…</option>{ordenados.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></label>
      <label className="text-xs text-muted-foreground">Linha da casa (opcional)<input inputMode="decimal" placeholder="ex.: 228,5" value={linha} onChange={(e) => setLinha(e.target.value)} className={sel} /></label>
    </div>
    {casa && fora && casa.id === fora.id && <p className="mt-2 text-sm text-destructive">Escolha dois times diferentes.</p>}
    {casa && fora && casa.id !== fora.id && !p && <p className="mt-2 text-sm text-muted-foreground">Faltam os dados de ritmo de um dos times agora.</p>}
    {p && casa && fora && <div className="mt-3 space-y-2 text-sm">
      <p className="text-foreground">Posses esperadas: <strong>{num(p.posses)}</strong> <span className="text-xs text-muted-foreground">(ritmo {num(casa.estilo!.posses)} × {num(fora.estilo!.posses)} ÷ média da liga {num(p.ritmoLiga)})</span></p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{([[casa, p.ataqueDefesa.casa, d?.casa], [fora, p.ataqueDefesa.fora, d?.fora]] as const).map(([t, a, dd]) => <div key={t.id} className="rounded-lg border border-border p-2 text-xs">
        <p className="font-semibold text-foreground">{t.nome}</p>
        <p className="text-muted-foreground">Ataque: <strong className={corNivel(a.nivelAtaque)}>{num(a.ataque)}</strong> pts/100 posses ({a.nivelAtaque === "alto" ? "forte" : a.nivelAtaque === "baixo" ? "fraco" : "médio"})</p>
        <p className="text-muted-foreground">Defesa: <strong className={corNivel(a.nivelDefesa)}>{num(a.defesa)}</strong> pts cedidos/100 posses ({a.nivelDefesa === "alto" ? "forte" : a.nivelDefesa === "baixo" ? "fraca" : "média"})</p>
        <p className="text-muted-foreground">Ritmo: <strong className={corNivel(t.estilo!.ritmo)}>{RITMO[t.estilo!.ritmo]}</strong> ({num(t.estilo!.posses)} posses)</p>
        {dd && dd.lista.length > 0 ? <div className="mt-1"><p className="text-destructive">Desfalques: −{num(dd.perda)} pontos</p>
          <ul className="text-muted-foreground">{dd.lista.map((x) => <li key={x.nome}>{x.nome} · {x.status} · {num(x.media)} pts/jogo{x.jogou < 100 ? ` · jogou ${x.jogou}% dos últimos 5` : ""} → −{num(x.perda)}</li>)}</ul></div>
          : d?.disponivel ? <p className="mt-1 text-muted-foreground">Sem desfalques que mudem a conta.</p> : null}
      </div>)}</div>
      {!userId ? <p className="text-[11px] text-muted-foreground">Entre na conta para a conta incluir os desfalques.</p>
        : des.isLoading ? <p className="animate-pulse text-[11px] text-muted-foreground">Lendo os desfalques…</p>
        : d && !d.disponivel ? <p className="text-[11px] text-muted-foreground">Desfalques só entram para jogo de hoje ou dos próximos 2 dias (ou o boletim da ESPN não respondeu).</p> : null}
      <p className="text-foreground">{casa.nome} <strong>{num(p.pontosCasa)}</strong> × <strong>{num(p.pontosFora)}</strong> {fora.nome}</p>
      <p className="text-lg font-semibold text-primary">Total esperado: {num(p.total)} pontos</p>
      {(() => { const r = projecaoRecenteNBA(p, casa, fora); if (!r) return null; const pct = (f: number) => `${f >= 1 ? "+" : ""}${num(Math.round((f - 1) * 1000) / 10)}%`; return (
        <div className="rounded-lg border border-dashed border-accent/60 p-2 text-xs">
          <p className="text-foreground">🧪 Com fase recente (teste): total <strong>{num(r.total)}</strong> · {casa.nome} <strong>{num(r.pontosCasa)}</strong> × <strong>{num(r.pontosFora)}</strong> {fora.nome}</p>
          <p className="text-muted-foreground">Últimos 10 jogos: {casa.nome} ataque {pct(r.fatores.ataqueCasa)}, defesa {pct(r.fatores.defesaCasa)} (pontos cedidos) · {fora.nome} ataque {pct(r.fatores.ataqueFora)}, defesa {pct(r.fatores.defesaFora)}. O acerto das duas versões é comparado no "Acerto da calculadora".</p>
        </div>); })()}
      {(() => { const c = projecaoCompletaNBA(p, casa, fora, new Date().toISOString()); return (
        <div className="rounded-lg border border-dashed border-accent/60 p-2 text-xs">
          <p className="text-foreground">🧪 Versão completa (teste): total <strong>{num(c.total)}</strong> · {casa.nome} <strong>{num(c.pontosCasa)}</strong> × <strong>{num(c.pontosFora)}</strong> {fora.nome}</p>
          <p className="text-muted-foreground">{c.ajustes.length ? c.ajustes.map((a) => `${a.nome}: ${a.pontos > 0 ? "+" : ""}${num(a.pontos)} (${a.detalhe})`).join(" · ") : "Casa e fora, cansaço e confronto direto não mudaram a conta."} O movimento da linha só entra nos "Jogos do dia", que acompanham a linha da 99play.</p>
        </div>); })()}
      <p className="text-xs text-muted-foreground">Variação usada: ±{num(p.desvio)} pontos (média de maior − menor total ÷ 4 = {num(p.desvioFaixa)} e da variação real dos jogos = {num(p.desvioReal)}).</p>
      <div className="overflow-x-auto"><table className="w-full min-w-[320px] text-left text-sm">
        <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-3">Linha</th><th className="pr-3 text-right">Mais de</th><th className="text-right">Menos de</th></tr></thead>
        <tbody>{p.linhas.map((x) => <tr key={x.linha} className={`border-t border-border ${Number.isFinite(l) && x.linha === l ? "bg-primary/10 font-semibold" : ""}`}>
          <td className="py-1.5 pr-3 text-foreground">{num(x.linha)}{Number.isFinite(l) && x.linha === l ? " · da casa" : ""}</td>
          <td className="pr-3 text-right"><Prob prob={x.mais} /></td><td className="text-right"><Prob prob={x.menos} /></td></tr>)}</tbody>
      </table></div>
      <div className="mt-3 border-t border-border pt-3">
        <h3 className="text-sm font-semibold text-foreground">Pontos de cada time</h3>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground">Linha da casa para {casa.nome} (opcional)<input inputMode="decimal" placeholder={`ex.: ${num(Math.round(p.casa.pontos) + 0.5)}`} value={linhaC} onChange={(e) => setLinhaC(e.target.value)} className={sel} /></label>
          <label className="text-xs text-muted-foreground">Linha da casa para {fora.nome} (opcional)<input inputMode="decimal" placeholder={`ex.: ${num(Math.round(p.fora.pontos) + 0.5)}`} value={linhaF} onChange={(e) => setLinhaF(e.target.value)} className={sel} /></label>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {([[casa, p.casa, lc], [fora, p.fora, lf]] as const).map(([t, x, lcasa]) => <div key={t.id} className="rounded-lg border border-border p-2">
            <p className="text-foreground"><strong>{t.nome}</strong>: <strong className="text-primary">{num(x.pontos)}</strong> pontos esperados <span className="text-xs text-muted-foreground">(±{num(x.desvio)})</span></p>
            {t.menor && t.maior && <p className="text-[11px] text-muted-foreground">Na temporada: menor {t.menor.pontos}, maior {t.maior.pontos}, média {num(t.media)}</p>}
            <table className="mt-1 w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground"><tr><th className="py-1 pr-2">Linha</th><th className="pr-2 text-right">Mais de</th><th className="text-right">Menos de</th></tr></thead>
              <tbody>{x.linhas.map((y) => <tr key={y.linha} className={`border-t border-border ${Number.isFinite(lcasa) && y.linha === lcasa ? "bg-primary/10 font-semibold" : ""}`}>
                <td className="py-1 pr-2 text-foreground">{num(y.linha)}{Number.isFinite(lcasa) && y.linha === lcasa ? " · da casa" : ""}</td>
                <td className="pr-2 text-right"><Prob prob={y.mais} /></td><td className="text-right"><Prob prob={y.menos} /></td></tr>)}</tbody>
            </table>
          </div>)}
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">Variação de cada time = média do quanto os pontos dele costumam variar e de (maior − menor pontuação) ÷ 4, entre 9 e 16 pontos.</p>
      </div>
      <p className="text-[11px] text-muted-foreground">Conta com a temporada inteira, o ritmo dos dois, o ataque de um contra a defesa do outro e os desfalques (cada desfalcado tira 50% da média de pontos dele, 25% se for dúvida; quem já não jogava não conta de novo). Não vê jogo em dias seguidos nem risco de lavada — o total da aba "Jogos e pontos" ajusta isso.</p>
    </div>}
  </section>;
}

/** Os jogos do dia pela calculadora: total esperado e o lado indicado na linha da 99play (guardados para o acerto). */
function JogosDaCalculadora({ data }: { data: string }) {
  const { userId } = useContaApostas();
  const ler = useServerFn(calculadoraDoDiaNBA);
  const q = useQuery({ queryKey: ["nba", "calculadora-dia", data], queryFn: () => ler({ data: { data } }), enabled: !!userId, staleTime: 10 * 60_000, refetchInterval: 15 * 60_000 });
  if (!userId) return null;
  return <section className="rounded-xl border border-border bg-card p-4" aria-label="Jogos do dia pela calculadora">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold text-foreground">Jogos do dia pela calculadora</h2>
      <Link to="/nba-acertos" search={{ aba: "calculadora" }} className="text-xs text-accent underline">Acerto da calculadora →</Link>
    </div>
    <p className="text-xs text-muted-foreground">Total esperado de cada jogo pela conta que aprende com esta temporada e a anterior (desde 16/12/2026; a conta normal previa pontos a menos) e o lado indicado na linha principal da 99play. Ficam guardados antes do jogo para medir o acerto.</p>
    {q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Calculando os jogos…</p>
      : q.isError ? <p role="alert" className="mt-2 text-sm text-destructive">Não foi possível calcular agora.</p>
      : !q.data?.palpites.length ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogo ainda por começar nesta data.</p>
      : <ul className="mt-2 divide-y divide-border">{q.data.palpites.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <div className="min-w-0"><p className="text-foreground"><strong>{p.jogo}</strong></p>
          <p className="text-xs text-muted-foreground">Total esperado{p.base === "aprendida" ? " (conta que aprende)" : ""} <strong className="text-foreground">{num(p.esperado)}</strong> (±{num(p.desvio)}){p.normal !== undefined && p.base === "aprendida" ? <> · conta normal {num(p.normal)}</> : null}{p.recente ? <> · 🧪 fase recente <strong className="text-foreground">{num(p.recente.esperado)}</strong></> : null}{p.completa ? <> · 🧪 completa <strong className="text-foreground">{num(p.completa.esperado)}</strong></> : null}{p.linha !== undefined ? <> · linha da 99play {num(p.linha)} → <strong className="text-foreground">{p.lado === "mais" ? "Mais" : "Menos"} de {num(p.linha)}</strong>{p.odd ? ` @ ${p.odd.toFixed(2).replace(".", ",")}` : ""}</> : " · sem linha da 99play ainda"}</p></div>
        {p.chance !== undefined && <Prob prob={p.chance} />}
        {(p.ia || (p.aprendida && p.base !== "aprendida")) && <div className="w-full rounded-lg border border-dashed border-accent/60 p-2 text-xs">
          {p.aprendida && p.base !== "aprendida" && <p className="text-muted-foreground">📈 Conta que aprende: total <strong className="text-foreground">{num(p.aprendida.esperado)}</strong> (aprendida com {p.aprendida.jogos} jogos desta temporada e da anterior)</p>}
          {p.ia && <p className="text-foreground">🤖 IA: total <strong>{num(p.ia.total)}</strong> → <strong>{p.ia.lado === "mais" ? "Mais" : "Menos"} de {num(p.ia.linha)}</strong>{p.ia.odd ? ` @ ${p.ia.odd.toFixed(2).replace(".", ",")}` : ""} · confiança {p.ia.confianca === "media" ? "média" : p.ia.confianca}{p.ia.motivo ? <span className="text-muted-foreground"> — {p.ia.motivo}</span> : null}</p>}
        </div>}
        {p.desfalques && <p className="w-full text-[11px] text-destructive">Desfalques: −{num(p.desfalques.casa + p.desfalques.fora)} pts · {p.desfalques.nomes.join(" · ")}</p>}
        {p.chanceMais !== undefined && p.chanceMenos !== undefined && <div className="w-full text-xs">
          <p className="text-muted-foreground">Na linha {num(p.linha!)}: <span className={p.chanceMais >= p.chanceMenos ? "font-bold text-primary" : ""}>Mais {num(p.chanceMais)}%</span> · <span className={p.chanceMenos > p.chanceMais ? "font-bold text-primary" : ""}>Menos {num(p.chanceMenos)}%</span></p>
          {(p.melhorMais || p.melhorMenos) && <p className="text-foreground">Maior chance (odd 1,40+): {p.melhorMais && <><strong>Mais de {num(p.melhorMais.linha)}</strong> {num(p.melhorMais.chance)}% @ {p.melhorMais.odd.toFixed(2).replace(".", ",")}</>}{p.melhorMais && p.melhorMenos && " · "}{p.melhorMenos && <><strong>Menos de {num(p.melhorMenos.linha)}</strong> {num(p.melhorMenos.chance)}% @ {p.melhorMenos.odd.toFixed(2).replace(".", ",")}</>}</p>}
        </div>}
      </li>)}</ul>}
  </section>;
}
