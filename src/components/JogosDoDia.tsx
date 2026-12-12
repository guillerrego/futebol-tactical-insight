import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, RefreshCw } from "lucide-react";
import { INTERVALO_JOGOS_MS, intervaloDe, opcoesDeAtualizacao } from "@/lib/atualizacao";
import { Button } from "@/components/ui/button";
import { BotaoCupom } from "@/components/BotaoCupom";
import { Prob } from "./Prob";
import { AnalisePartida } from "./AnalisePartida";
import { useServerFn } from "@tanstack/react-start";
import { buscarOdds99 } from "@/lib/odds-99play.functions";
import { candidatos99, linkEvento99, oddsDoJogo, oportunidadesEV } from "@/lib/odds-99play";
import { CotacoesFutebol } from "@/components/CotacoesFutebol";
import { registrarEV } from "@/lib/ev-palpites.functions";
import { useCalibracao } from "@/lib/use-calibracao";
import { EscanteiosJogo } from "@/components/EscanteiosJogo";
import { AoVivoFutebol } from "@/components/AoVivoFutebol";
import { OddsAltas } from "@/components/OddsAltas";
import { ValorPinnacle } from "@/components/ValorPinnacle";
import { MultiplaOdd3a5 } from "@/components/MultiplaOdd3a5";
import { MelhoresMercados } from "@/components/MelhoresMercados";
import { GolsPorTime } from "@/components/GolsPorTime";
import { PalpitesRepetidos } from "@/components/PalpitesRepetidos";
import { situacoesDoDia } from "@/lib/must-win.functions";
import { EntrarApostas, useContaApostas } from "./ContaApostas";
import { jogoVisivel } from "@/lib/jogos-visiveis";

type Linha = { linha: number; mais: number; menos: number };
/** Linhas de gols; com `cupom`, as de 75%+ ganham o botão de cupom (nome do mercado igual ao da conferência automática). */
function Linhas({ l, pequeno, cupom }: { l: Linha[]; pequeno?: boolean; cupom?: { fixture_id: number; jogo: string; time?: string } }) {
  return (
    <div className={`mt-2 grid gap-1.5 ${pequeno ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-6"}`}>
      {l.map((x) => {
        const mais = x.mais >= x.menos;
        const forte = Math.max(x.mais, x.menos) >= 85;
        const probSel = mais ? x.mais : x.menos;
        const probOutro = mais ? x.menos : x.mais;
        return (
          <div key={x.linha} className={`rounded border p-1 text-center text-xs ${forte ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
            <div className="flex w-full flex-col gap-1 whitespace-normal px-0 py-1 text-inherit">
              <span className="font-bold">{mais ? "Mais" : "Menos"} {String(x.linha).replace(".", ",")}</span>
              <Prob prob={probSel} sobrePrimario={forte} className={`font-display leading-none ${pequeno ? "text-base" : "text-lg"}`} />
            </div>
            {!pequeno && <div className={`w-full whitespace-normal p-0 text-xs ${forte ? "opacity-80" : "text-muted-foreground"}`}>{mais ? "menos" : "mais"} <Prob prob={probOutro} sobrePrimario={forte} /></div>}
            {cupom && probSel >= 75 && <div className="mt-1"><BotaoCupom className={forte ? "bg-background text-foreground" : ""} sel={{ fixture_id: cupom.fixture_id, jogo: cupom.jogo, mercado: `${cupom.time ? `${cupom.time}: ` : ""}${mais ? "Mais" : "Menos"} de ${x.linha} gols`, probabilidade: Math.round(probSel) }} /></div>}
          </div>
        );
      })}
    </div>
  );
}
type Faixa = { media: number; min: number; max: number; provavel: number; chance: number };
type Ultimos = { jogos: { data: string; adversario: string; mandante: boolean; gp: number; gc: number; r: "V" | "E" | "D" }[];
  v: number; e: number; d: number; golsPro: number; golsContra: number; over25: number; ambos: number };

function Forma({ nome, u }: { nome: string; u?: Ultimos | undefined }) {
  if (!u || !u.jogos.length)
    return (
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium">{nome}</span>
        <span className="flex gap-1">
          {Array.from({ length: 7 }, (_, i) => <span key={i} className="h-5 w-5 animate-pulse rounded bg-muted" />)}
        </span>
      </div>
    );
  const faltam = 7 - u.jogos.length;
  const cor = { V: "bg-accent text-accent-foreground", E: "bg-muted text-foreground", D: "bg-destructive text-destructive-foreground" };
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-medium">{nome}</span>
        <span className="flex gap-1">
          {u.jogos.map((j, i) => (
            <span key={i} title={`${j.mandante ? "vs" : "@"} ${j.adversario} ${j.gp}-${j.gc}`} className={`grid h-5 w-5 place-items-center rounded text-[10px] font-bold ${cor[j.r]}`}>{j.r}</span>
          ))}
          {Array.from({ length: Math.max(0, faltam) }, (_, i) => <span key={`f${i}`} title="Ainda carregando" className="h-5 w-5 rounded border border-dashed border-border" />)}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {faltam > 0 ? `${u.jogos.length} de 7 jogos (restante carregando)` : "7 jogos"}: {u.v}V {u.e}E {u.d}D · gols {u.golsPro}-{u.golsContra} · +2.5 em {u.over25}% · ambos marcam {u.ambos}%
      </p>
      <ul className="mt-1 grid gap-0.5 text-xs sm:grid-cols-2">
        {u.jogos.map((j, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className={`grid h-4 w-4 shrink-0 place-items-center rounded text-[9px] font-bold ${cor[j.r]}`}>{j.r}</span>
            <span className="text-muted-foreground">{j.data.slice(8, 10)}/{j.data.slice(5, 7)}</span>
            <span className="truncate">{j.mandante ? `${nome} ${j.gp} × ${j.gc} ${j.adversario}` : `${j.adversario} ${j.gc} × ${j.gp} ${nome}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Jogo = {
  lc?: number; lf?: number;
  contextoEstatistico?: unknown; dadosColetadosEm?: string; dadosIncompletos?: boolean;
  id: number; hora: string; status: string; liga: string; casa: string; casaLogo: string; fora: string; foraLogo: string;
  placar: string | null; oddsMercados?: Record<string, { odd: number; casa: string }>; percent: { casa: number; empate: number; fora: number }; dica: string | null; gols: string | null; melhor: number; ultimosCasa?: Ultimos; ultimosFora?: Ultimos; mercados: { nome: string; prob: number }[]; principais?: { nome: string; prob: number }[]; previsaoGols?: { total: number; casa: number; fora: number; min: number; max: number; chance: number; timeCasa?: Faixa; timeFora?: Faixa; linhas?: Linha[]; linhasCasa?: Linha[]; linhasFora?: Linha[] } | null; desfalques?: { casa: { nome: string; motivo: string }[]; fora: { nome: string; motivo: string }[] };
  confrontos?: { data: string; gc: number; gf: number }[];
  pilares?: { nome: string; texto: string; efeito: string }[];
  ajustePilares?: { vitoria: number; fatorCasa: number; fatorFora: number };
};

const traduz = (d: string) =>
  d.replace("Double chance", "Dupla chance").replace("Winner", "Vitória").replace(" or draw", " ou empate")
    .replace("Combo", "Combinado").replace("and target", "e").replace("goals", "gols").replace("Under", "Menos de").replace("Over", "Mais de");

export function JogosDoDia({ comData = true }: { comData?: boolean }) {
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => {
    const atualizar = () => setAgora(Date.now());
    atualizar();
    const timer = window.setInterval(atualizar, INTERVALO_JOGOS_MS);
    window.addEventListener("focus", atualizar);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", atualizar); };
  }, []);
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [data, setData] = useState(hoje);

  // A lista se renova sozinha a cada 30s enquanto a aba está aberta, e sempre ao
  // voltar para ela ou reconectar a internet.
  const consulta = useQuery({
    queryKey: ["jogos", data],
    queryFn: async () => {
      const r = await fetch(`/api/jogos?data=${data}`);
      const j = await r.json();
      if (j.erro) throw new Error(j.erro);
      return j as { data: string; jogos: Jogo[]; salvo?: boolean; aviso?: string };
    },
    refetchInterval: (q) => intervaloDe(q.state.data),
    ...opcoesDeAtualizacao,
    retry: 1,
  });
  const jogos = consulta.data?.jogos && agora !== null ? consulta.data.jogos.filter((j) => jogoVisivel(j, agora)) : null;
  const { userId, carregando: carregandoConta } = useContaApostas();
  const lerOdds = useServerFn(buscarOdds99);
  const queryClient = useQueryClient();
  const times99 = (jogos ?? []).filter((j) => !j.placar).map((j) => ({ casa: j.casa, fora: j.fora, fixture: j.id }));
  const chaveOdds = ["odds-99play", userId, times99.map((t) => `${t.casa}-${t.fora}`).join("|")];
  const situacoes = useQuery({ queryKey: ["must-win", data], queryFn: () => situacoesDoDia({ data: { data } }), staleTime: 10 * 60_000, refetchOnWindowFocus: false, enabled: !!jogos?.length });
  const odds99 = useQuery({ queryKey: chaveOdds, queryFn: async () => {
    const resposta = await lerOdds({ data: { jogos: times99.slice(0, 150) } });
    if ("erro" in resposta) throw new Error(resposta.erro);
    return resposta;
  }, enabled: !!userId && times99.length > 0, refetchInterval: 10 * 60 * 1000, refetchOnWindowFocus: true, retry: 0 });
  const [atualizandoEV, setAtualizandoEV] = useState(false);
  const [erroEV, setErroEV] = useState("");
  const atualizarEV = async () => {
    if (!userId || times99.length === 0) return;
    setAtualizandoEV(true);
    setErroEV("");
    try {
      const novo = await lerOdds({ data: { jogos: times99.slice(0, 150), forcar: true } });
      if ("erro" in novo) throw new Error(novo.erro);
      queryClient.setQueryData(chaveOdds, novo);
    } catch { setErroEV("Não foi possível atualizar as odds da 99play. Tente novamente."); }
    finally { setAtualizandoEV(false); }
  };
  useEffect(() => { setErroEV(""); }, [data, userId]);
  const lista99 = odds99.data && "odds" in odds99.data ? odds99.data.odds : [];
  const gravarEV = useServerFn(registrarEV);
  const cal = useCalibracao();
  const corrigirFut = (p: number) => cal.corrigir("futebol", p);
  const evAtuais = userId && jogos ? oportunidadesEV(jogos, lista99, corrigirFut) : [];
  const evPorJogo = Array.from(new Set(evAtuais.map((o) => o.id))).map((id) => ({
    id,
    jogo: jogos?.find((j) => j.id === id),
    oportunidades: evAtuais.filter((o) => o.id === id),
  }))
    // Jogos em ordem de horário (o mais cedo primeiro); dentro do jogo, maior EV primeiro.
    .sort((a, b) => (a.jogo?.hora ?? "9999").localeCompare(b.jogo?.hora ?? "9999"));
  const assinaturaEV = evAtuais.map((o) => `${o.id}:${o.resultado}`).join("|");
  useEffect(() => {
    // O histórico guarda a chance sem a correção: assim a calibração continua medindo o modelo, sem se corrigir duas vezes.
    if (evAtuais.length) gravarEV({ data: { itens: evAtuais.slice(0, 300).map(({ probBruta, ...o }) => ({ ...o, prob: probBruta ?? o.prob })) } }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinaturaEV]);
  const erro = consulta.isError
    ? consulta.error instanceof Error && consulta.error.message
      ? consulta.error.message
      : "Erro de conexão."
    : "";

  return (
    <section>
        {comData && (
          <div className="mb-6 text-center">
            <input type="date" aria-label="Data dos jogos" value={data} onChange={(e) => e.target.value && setData(e.target.value)} className="field mx-auto w-48" />
          </div>
        )}
        {(() => { const evs = evAtuais; return (
          <section aria-label="Oportunidades EV+" className="mb-6 rounded-2xl border-2 border-primary bg-primary/10 p-4">
            <div className="flex items-center justify-between gap-2"><h2 className="font-display text-xl uppercase">Oportunidades EV+ · 99play</h2><Button size="sm" variant="outline" onClick={atualizarEV} disabled={!userId || !times99.length || atualizandoEV || odds99.isFetching}><RefreshCw className={atualizandoEV || odds99.isFetching ? "animate-spin" : ""} />Atualizar</Button></div>
            <p className="text-xs text-muted-foreground">Todos os mercados com odd na 99play · Chance ajustada com a odd da casa, de pelo menos 70% · EV (chance × odd − 1) de 5% ou mais · Sem garantia de retorno</p>
            {erroEV && <p role="alert" className="mt-2 text-sm text-destructive">{erroEV}</p>}
            {carregandoConta ? <p className="mt-2 text-sm text-muted-foreground">Conferindo sua conta…</p> : !userId ? <div className="mt-3 space-y-2"><p className="text-sm text-muted-foreground">Entre na sua conta para consultar as oportunidades EV+ da 99play.</p><EntrarApostas /></div> : evs.length ? <div className="mt-4 divide-y-2 divide-primary/30">{evPorJogo.map((grupo) => <article key={grupo.id} aria-label={grupo.oportunidades[0]?.jogo} className="py-4 first:pt-0 last:pb-0">
              <header className="mb-2">
                <h3 className="break-words font-display text-xl uppercase">{grupo.oportunidades[0]?.jogo}</h3>
                {grupo.jogo && <p className="mt-1 break-words text-xs text-muted-foreground">{grupo.jogo.liga} · {new Date(grupo.jogo.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</p>}
              </header>
              <ul className="divide-y divide-border">{grupo.oportunidades.map((o) => <li key={`${o.id}-${o.resultado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <strong className="min-w-0 break-words">{o.resultado}</strong>
              <span className="flex flex-wrap items-center gap-2 text-xs"><span><Prob prob={o.prob} /></span><span>odd {o.odd.toFixed(2).replace(".", ",")}</span><span className="rounded bg-primary px-2 py-0.5 font-bold text-primary-foreground">EV +{o.ev}%</span>
                <BotaoCupom sel={{ fixture_id: o.id, jogo: o.jogo, mercado: o.resultado, probabilidade: o.prob }} className="h-8" />
                <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 px-2.5 text-xs">
                  <a href={linkEvento99(o.eventoId)} target="_blank" rel="noreferrer" title={`Abrir ${o.resultado} na 99play`} aria-label={`Abrir ${o.resultado} de ${o.jogo} na 99play`}>
                    <ExternalLink aria-hidden="true" />Abrir na 99play
                  </a>
                </Button>
              </span>
            </li>)}</ul></article>)}</div> : <p role={odds99.isError ? "alert" : "status"} className={`mt-2 text-sm ${odds99.isError ? "text-destructive" : "text-muted-foreground"}`}>{!jogos ? "Carregando jogos…" : !times99.length ? "Não há jogos em aberto nesta data para comparar com a 99play." : odds99.isError ? "Não foi possível consultar as odds da 99play. Clique em Atualizar para tentar novamente." : odds99.isPending ? "Lendo odds da 99play…" : !lista99.length ? "A 99play não retornou odds para os jogos desta data." : "As odds foram consultadas, mas nenhuma oportunidade atende aos critérios EV+ nesta data."}</p>}
          </section>); })()}
        <MelhoresMercados data={data} />
        <ValorPinnacle esporte="futebol" data={data} />
        <OddsAltas esporte="futebol" data={data} />
        <MultiplaOdd3a5 data={data} />
        {jogos && <GolsPorTime jogos={jogos} />}
        {userId && jogos && <PalpitesRepetidos data={data} jogos={jogos} lista99={lista99} corrigir={corrigirFut} />}
        {userId && agora !== null && <CotacoesFutebol carregando={odds99.isPending} candidatos={jogos ? candidatos99(jogos.filter((j) => !j.placar && Date.parse(j.hora) > agora), lista99, corrigirFut) : []} />}
        {erro &&<p role="alert" className="text-center text-destructive">{erro}</p>}
        {consulta.data?.aviso && <p role="status" className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-center text-sm text-amber-200">{consulta.data.aviso}</p>}
        {!jogos && !erro && <p className="animate-pulse text-center text-muted-foreground">Calculando probabilidades…</p>}
        {jogos?.length === 0 && <p className="text-center text-muted-foreground">Nenhum jogo dos seus campeonatos nesta data.</p>}
        <div className="space-y-3">
          {jogos?.map((j) => {
            const opcoes = [["casa", j.casa], ["empate", "Empate"], ["fora", j.fora]] as const;
            return (
              <article id={`jogo-${j.id}`} key={j.id} className="scroll-mt-4 rounded-2xl border border-border bg-card p-5 text-card-foreground">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{j.liga}</span>
                  <span className="flex items-center gap-2">
                    <span>{j.placar ? `Encerrado · ${j.placar}` : new Date(j.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
                    {!j.placar && (() => { const ev = oddsDoJogo(lista99, j.casa, j.fora)?.eventoId; return (
                      // Botão da 99play ao lado da hora (pedido do usuário): abre o jogo quando ele foi achado na 99play; senão, o futebol da casa.
                      <a href={ev ? linkEvento99(ev) : "https://99play.io/sports"} target="_blank" rel="noreferrer" aria-label={`Abrir ${j.casa} × ${j.fora} na 99play`}
                        className="inline-flex items-center rounded-md bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground hover:opacity-90">99play ↗</a>); })()}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 font-display text-xl uppercase">
                  <span className="flex items-center gap-2"><img src={j.casaLogo} alt="" className="h-6 w-6" />{j.casa}</span>
                  <span className="text-accent">×</span>
                  <span className="flex items-center gap-2 text-right">{j.fora}<img src={j.foraLogo} alt="" className="h-6 w-6" /></span>
                </div>
                {j.dadosIncompletos && (
                  <p className="mt-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs text-amber-200">
                    Dados incompletos: a API-Football ainda não publicou a previsão deste jogo. Os palpites abaixo usam só os últimos jogos dos times.
                  </p>
                )}
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {opcoes.map(([k, n]) => (
                    <div key={k} className={`rounded-lg border p-2 ${j.percent[k] === j.melhor && j.melhor > 0 ? "border-accent bg-accent/15" : "border-border"}`}>
                      <div className="truncate text-xs text-muted-foreground">{n}</div>
                      <div className="font-display text-2xl"><Prob prob={j.percent[k]} /></div>
                    </div>
                  ))}
                </div>
                {(() => { const o = j.placar ? null : oddsDoJogo(lista99, j.casa, j.fora); return o && o.um > 0 && (
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="font-semibold text-foreground">99play</span>
                    <span>{j.casa} <strong className="text-foreground">{o.um.toFixed(2).replace(".", ",")}</strong></span>
                    <span>Empate <strong className="text-foreground">{o.empate.toFixed(2).replace(".", ",")}</strong></span>
                    <span>{j.fora} <strong className="text-foreground">{o.dois.toFixed(2).replace(".", ",")}</strong></span>
                  </p>); })()}
                <div className="mt-3 space-y-2 rounded-lg border border-border p-3">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Últimos 7 jogos</p>
                  <Forma nome={j.casa} u={j.ultimosCasa} />
                  <Forma nome={j.fora} u={j.ultimosFora} />
                </div>
                <div className="mt-3 rounded-lg border-2 border-primary bg-primary/10 p-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">Mercados principais (85%+) · gols por time e total</p>
                  {j.previsaoGols && (
                    <div className="mt-2 rounded-md bg-card p-2">
                      <p className="text-sm">
                        <strong>Gols na partida:</strong> cerca de <span className="font-display text-xl">{j.previsaoGols.total}</span>
                        {" "}· mais provável entre <strong>{j.previsaoGols.min}</strong> e <strong>{j.previsaoGols.max}</strong> gols (<Prob prob={j.previsaoGols.chance} />)
                      </p>
                      {j.previsaoGols.linhas && <Linhas l={j.previsaoGols.linhas} {...(j.placar ? {} : { cupom: { fixture_id: j.id, jogo: `${j.casa} × ${j.fora}` } })} />}
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {([[j.casa, j.previsaoGols.timeCasa, j.previsaoGols.linhasCasa], [j.fora, j.previsaoGols.timeFora, j.previsaoGols.linhasFora]] as const).map(([nome, f, ls]) => f && (
                          <div key={nome} className="rounded border border-border p-2 text-sm">
                            <div className="truncate text-xs text-muted-foreground">{nome}</div>
                            <div><span className="font-display text-xl">{f.provavel}</span> gol{f.provavel === 1 ? "" : "s"} (mais provável)</div>
                            <div className="text-xs text-muted-foreground">entre {f.min} e {f.max} (<Prob prob={f.chance} />) · média {f.media}</div>
                            {ls && <Linhas l={ls} pequeno {...(j.placar ? {} : { cupom: { fixture_id: j.id, jogo: `${j.casa} × ${j.fora}`, time: nome } })} />}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {j.principais?.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {j.principais.map((m) => (
                        <span key={m.nome} className="inline-flex h-auto max-w-full items-center gap-2 whitespace-normal rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">
                          <span>{m.nome} · <strong><Prob prob={m.prob} sobrePrimario /></strong></span>
                          <BotaoCupom sel={{ fixture_id: j.id, jogo: `${j.casa} × ${j.fora}`, mercado: m.nome, probabilidade: m.prob }} className="bg-background text-foreground" />
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">Nenhum mercado principal com 85% ou mais.</p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    Desfalques: {j.casa} {j.desfalques?.casa.length ?? 0} · {j.fora} {j.desfalques?.fora.length ?? 0}
                    {[...(j.desfalques?.casa ?? []), ...(j.desfalques?.fora ?? [])].length > 0 && (
                      <> — {[...(j.desfalques?.casa ?? []), ...(j.desfalques?.fora ?? [])].map((d) => d.nome).join(", ")}</>
                    )}
                  </p>
                  {(() => { const st = situacoes.data?.[j.id]; if (!st) return null; const ss = [st.casa, st.fora].filter((x): x is NonNullable<typeof x> => !!x);
                    return <div className="mt-2 flex flex-col gap-1">{ss.map((x) => <p key={x.texto} className={`rounded-md px-2 py-1 text-xs font-semibold ${x.nivel === "must" ? "bg-destructive/20 text-destructive" : x.nivel === "pressao" ? "bg-amber-500/20 text-amber-200" : "bg-muted text-muted-foreground"}`}>{x.nivel === "must" ? "⚠ MUST WIN · " : x.nivel === "pressao" ? "🔥 Pressão · " : "💤 "}{x.texto}</p>)}</div>; })()}
                  {j.confrontos && j.confrontos.length > 0 && (() => { const cs = j.confrontos; const v = cs.filter((x) => x.gc > x.gf).length, e = cs.filter((x) => x.gc === x.gf).length;
                    return <p className="mt-1 text-xs text-muted-foreground">Confrontos diretos ({cs.length}): {j.casa} {v} V · {e} E · {cs.length - v - e} D · {(cs.reduce((s, x) => s + x.gc + x.gf, 0) / cs.length).toFixed(1).replace(".", ",")} gols por jogo · ambos marcaram em {cs.filter((x) => x.gc > 0 && x.gf > 0).length} · último {cs[0]!.gc} × {cs[0]!.gf}</p>; })()}
                  {j.pilares && j.pilares.length > 0 && <details className="mt-2 rounded-lg border border-border bg-background/40 p-2">
                    <summary className="cursor-pointer text-xs font-semibold text-accent">Análise em {j.pilares.length} pontos{j.ajustePilares && Math.abs(j.ajustePilares.vitoria) >= 0.5 ? ` · favorece ${j.ajustePilares.vitoria > 0 ? j.casa : j.fora}` : ""}</summary>
                    <ol className="mt-2 space-y-1.5 text-xs">{j.pilares.map((x, i) => <li key={x.nome}><p className="font-semibold text-foreground">{i + 1}. {x.nome}</p><p className="text-muted-foreground">{x.texto}</p><p className={x.efeito === "neutro" ? "text-muted-foreground" : "text-primary"}>→ {x.efeito}</p></li>)}</ol>
                    <p className="mt-2 text-[11px] text-muted-foreground">Esses pontos já estão nas porcentagens deste jogo (ajustes pequenos e limitados sobre a previsão da fonte). Os gols usam Dixon-Coles, que corrige a chance de 0×0, 1×0, 0×1 e 1×1.</p>
                  </details>}
                  {!["FT", "AET", "PEN"].includes(j.status ?? "") && <AoVivoFutebol fixture={j.id} hora={j.hora} />}
                  {!j.placar && <EscanteiosJogo fixture={j.id} evento99={oddsDoJogo(lista99, j.casa, j.fora)?.eventoId} />}
                </div>
                <div className="mt-3">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Melhores mercados (75%+)</p>
                  {j.mercados.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {j.mercados.map((m) => (
                        <span key={m.nome} className="inline-flex h-auto max-w-full items-center gap-2 whitespace-normal rounded-md border border-accent bg-accent/15 px-3 py-2 text-sm">
                          <span>{m.nome} · <strong><Prob prob={m.prob} /></strong></span>
                          <BotaoCupom sel={{ fixture_id: j.id, jogo: `${j.casa} × ${j.fora}`, mercado: m.nome, probabilidade: m.prob }} />
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">Nenhum mercado com 75% ou mais.</p>
                  )}
                </div>
                {j.dica && <p className="mt-3 text-sm"><strong>Dica:</strong> {traduz(j.dica)}{j.gols ? ` · Gols: ${j.gols.startsWith("-") ? "menos de " + j.gols.slice(1) : "mais de " + j.gols.replace("+", "")}` : ""}</p>}
                <AnalisePartida jogo={j} />
              </article>
            );
          })}
        </div>
        <p className="mt-8 text-center text-xs text-muted-foreground">Probabilidades são estimativas, não garantia de resultado.</p>
    </section>
  );
}
