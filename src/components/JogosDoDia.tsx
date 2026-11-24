import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { TicketPlus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApostaDialog } from "./ApostaDialog";
import type { SelecaoAposta } from "@/lib/apostas";
import { ev } from "@/lib/odds";

type OddsMap = Record<string, { odd: number; casa: string }>;
/** EV (%) de um mercado; mostra só quando positivo. */
const evDe = (odds: OddsMap | undefined, nome: string, prob: number) => {
  const o = odds?.[nome];
  if (!o) return null;
  const v = ev(prob, o.odd);
  return v > 0 ? v : null;
};

type Linha = { linha: number; mais: number; menos: number };
function Linhas({ l, pequeno, odds, prefixo = "", onApostar }: { l: Linha[]; pequeno?: boolean; odds?: OddsMap | undefined; prefixo?: string; onApostar: (linha: number, mais: boolean, prob: number) => void }) {
  return (
    <div className={`mt-2 grid gap-1.5 ${pequeno ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-6"}`}>
      {l.map((x) => {
        const mais = x.mais >= x.menos;
        const forte = Math.max(x.mais, x.menos) >= 85;
        const evMais = evDe(odds, `${prefixo}Mais de ${x.linha} gols`, x.mais);
        const evMenos = evDe(odds, `${prefixo}Menos de ${x.linha} gols`, x.menos);
        const evSel = mais ? evMais : evMenos;
        const evOutro = mais ? evMenos : evMais;
        return (
          <div key={x.linha} className={`rounded border p-1 text-center text-xs ${forte ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
            <Button variant="ghost" title="Registrar aposta" aria-label={`Registrar ${mais ? "Mais" : "Menos"} de ${x.linha} gols`} onClick={() => onApostar(x.linha, mais, mais ? x.mais : x.menos)} className="h-auto w-full flex-col gap-1 whitespace-normal px-0 py-1 text-inherit">
              <span className="font-bold">{mais ? "Mais" : "Menos"} {String(x.linha).replace(".", ",")}</span>
              <span className={`font-display leading-none ${pequeno ? "text-base" : "text-lg"}`}>{mais ? x.mais : x.menos}%</span>
              {evSel !== null && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${forte ? "bg-background/20" : "bg-accent text-accent-foreground"}`}>EV +{evSel}%</span>}
              <span className="flex items-center gap-1 rounded bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground"><TicketPlus className="h-3 w-3" />Apostar</span>
            </Button>
            {!pequeno && <Button variant="ghost" className={`h-auto w-full whitespace-normal p-0 text-xs ${forte ? "opacity-80" : "text-muted-foreground"}`} title="Registrar aposta no outro lado" onClick={() => onApostar(x.linha, !mais, mais ? x.menos : x.mais)}>{mais ? "menos" : "mais"} {mais ? x.menos : x.mais}%{evOutro !== null ? ` · EV +${evOutro}%` : ""}</Button>}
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
  id: number; hora: string; status: string; liga: string; casa: string; casaLogo: string; fora: string; foraLogo: string;
  placar: string | null; oddsMercados?: Record<string, { odd: number; casa: string }>; percent: { casa: number; empate: number; fora: number }; dica: string | null; gols: string | null; melhor: number; ultimosCasa?: Ultimos; ultimosFora?: Ultimos; mercados: { nome: string; prob: number }[]; principais?: { nome: string; prob: number }[]; previsaoGols?: { total: number; casa: number; fora: number; min: number; max: number; chance: number; timeCasa?: Faixa; timeFora?: Faixa; linhas?: Linha[]; linhasCasa?: Linha[]; linhasFora?: Linha[] } | null; desfalques?: { casa: { nome: string; motivo: string }[]; fora: { nome: string; motivo: string }[] };
};

const traduz = (d: string) =>
  d.replace("Double chance", "Dupla chance").replace("Winner", "Vitória").replace(" or draw", " ou empate")
    .replace("Combo", "Combinado").replace("and target", "e").replace("goals", "gols").replace("Under", "Menos de").replace("Over", "Mais de");

export function JogosDoDia({ comData = true }: { comData?: boolean }) {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [data, setData] = useState(hoje);
  const [jogos, setJogos] = useState<Jogo[] | null>(null);
  const [erro, setErro] = useState("");
  const [selecao, setSelecao] = useState<SelecaoAposta | null>(null);
  const [opcoesJogo, setOpcoesJogo] = useState<SelecaoAposta[] | null>(null);
  const apostar = (j: Jogo, mercado: string, probabilidade: number) => setSelecao({ fixture_id: j.id, jogo: `${j.casa} × ${j.fora}`, mercado, probabilidade });
  const opcoesAposta = (j: Jogo): SelecaoAposta[] => {
    const base = { fixture_id: j.id, jogo: `${j.casa} × ${j.fora}` };
    const lista: SelecaoAposta[] = [];
    for (const m of j.principais ?? []) lista.push({ ...base, mercado: m.nome, probabilidade: m.prob });
    for (const m of j.mercados) lista.push({ ...base, mercado: m.nome, probabilidade: m.prob });
    const pg = j.previsaoGols;
    const linhas = (ls: Linha[] | undefined, prefixo: string) => {
      for (const x of ls ?? []) {
        lista.push({ ...base, mercado: `${prefixo}Mais de ${x.linha} gols`, probabilidade: x.mais });
        lista.push({ ...base, mercado: `${prefixo}Menos de ${x.linha} gols`, probabilidade: x.menos });
      }
    };
    linhas(pg?.linhas, "");
    linhas(pg?.linhasCasa, `${j.casa}: `);
    linhas(pg?.linhasFora, `${j.fora}: `);
    return lista;
  };

  useEffect(() => {
    setJogos(null); setErro("");
    fetch(`/api/jogos?data=${data}`).then((r) => r.json())
      .then((j) => (j.erro ? setErro(j.erro) : setJogos(j.jogos)))
      .catch(() => setErro("Erro de conexão."));
  }, [data]);

  return (
    <section>
        <div className="mb-5 flex justify-end"><Button asChild variant="outline"><Link to="/apostas"><Wallet />Minhas apostas</Link></Button></div>
        {comData && (
          <div className="mb-6 text-center">
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="field mx-auto w-48" />
          </div>
        )}
        {erro && <p className="text-center text-destructive">{erro}</p>}
        {!jogos && !erro && <p className="animate-pulse text-center text-muted-foreground">Calculando probabilidades…</p>}
        {jogos?.length === 0 && <p className="text-center text-muted-foreground">Nenhum jogo dos seus campeonatos nesta data.</p>}
        <div className="space-y-3">
          {jogos?.map((j) => {
            const opcoes = [["casa", j.casa], ["empate", "Empate"], ["fora", j.fora]] as const;
            return (
              <article key={j.id} className="rounded-2xl border border-border bg-card p-5 text-card-foreground">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{j.liga}</span>
                  <span className="flex items-center gap-2">
                    <Button size="sm" variant="outline" title="Registrar várias apostas deste jogo" aria-label={`Apostas de ${j.casa} contra ${j.fora}`} onClick={() => { setSelecao({ fixture_id: j.id, jogo: `${j.casa} × ${j.fora}`, mercado: "", probabilidade: 0 }); setOpcoesJogo(opcoesAposta(j)); }}>
                      <TicketPlus />Apostas
                    </Button>
                    <span>{j.placar ? `Encerrado · ${j.placar}` : new Date(j.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 font-display text-xl uppercase">
                  <span className="flex items-center gap-2"><img src={j.casaLogo} alt="" className="h-6 w-6" />{j.casa}</span>
                  <span className="text-accent">×</span>
                  <span className="flex items-center gap-2 text-right">{j.fora}<img src={j.foraLogo} alt="" className="h-6 w-6" /></span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  {opcoes.map(([k, n]) => (
                    <div key={k} className={`rounded-lg border p-2 ${j.percent[k] === j.melhor && j.melhor > 0 ? "border-accent bg-accent/15" : "border-border"}`}>
                      <div className="truncate text-xs text-muted-foreground">{n}</div>
                      <div className="font-display text-2xl">{j.percent[k]}%</div>
                    </div>
                  ))}
                </div>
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
                        {" "}· mais provável entre <strong>{j.previsaoGols.min}</strong> e <strong>{j.previsaoGols.max}</strong> gols ({j.previsaoGols.chance}%)
                      </p>
                      {j.previsaoGols.linhas && <Linhas l={j.previsaoGols.linhas} odds={j.oddsMercados} onApostar={(linha, mais, prob) => apostar(j, `${mais ? "Mais" : "Menos"} de ${linha} gols`, prob)} />}
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {([[j.casa, j.previsaoGols.timeCasa, j.previsaoGols.linhasCasa], [j.fora, j.previsaoGols.timeFora, j.previsaoGols.linhasFora]] as const).map(([nome, f, ls]) => f && (
                          <div key={nome} className="rounded border border-border p-2 text-sm">
                            <div className="truncate text-xs text-muted-foreground">{nome}</div>
                            <div><span className="font-display text-xl">{f.provavel}</span> gol{f.provavel === 1 ? "" : "s"} (mais provável)</div>
                            <div className="text-xs text-muted-foreground">entre {f.min} e {f.max} ({f.chance}%) · média {f.media}</div>
                            {ls && <Linhas l={ls} pequeno odds={j.oddsMercados} prefixo={`${nome}: `} onApostar={(linha, mais, prob) => apostar(j, `${nome}: ${mais ? "Mais" : "Menos"} de ${linha} gols`, prob)} />}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {j.principais?.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {j.principais.map((m) => {
                        const e = evDe(j.oddsMercados, m.nome, m.prob);
                        return (
                          <Button key={m.nome} title="Registrar aposta" onClick={() => apostar(j, m.nome, m.prob)} className="h-auto max-w-full whitespace-normal px-3 py-2 text-sm">
                            <TicketPlus />Apostar {m.nome} · <strong>{m.prob}%</strong>{e !== null && <span className="rounded bg-background/20 px-1.5 py-0.5 text-[11px] font-bold">EV +{e}%</span>}
                          </Button>
                        );
                      })}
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
                </div>
                <div className="mt-3">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Melhores mercados (75%+)</p>
                  {j.mercados.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {j.mercados.map((m) => {
                        const e = evDe(j.oddsMercados, m.nome, m.prob);
                        return (
                          <Button key={m.nome} variant="outline" title="Registrar aposta" onClick={() => apostar(j, m.nome, m.prob)} className="h-auto max-w-full whitespace-normal border-accent bg-accent/15 px-3 py-2 text-sm">
                            <TicketPlus />Apostar {m.nome} · <strong>{m.prob}%</strong>{e !== null && <span className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-bold text-accent-foreground">EV +{e}%</span>}
                          </Button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">Nenhum mercado com 75% ou mais.</p>
                  )}
                </div>
                {j.dica && <p className="mt-3 text-sm"><strong>Dica:</strong> {traduz(j.dica)}{j.gols ? ` · Gols: ${j.gols.startsWith("-") ? "menos de " + j.gols.slice(1) : "mais de " + j.gols.replace("+", "")}` : ""}</p>}
              </article>
            );
          })}
        </div>
        <p className="mt-8 text-center text-xs text-muted-foreground">Probabilidades são estimativas, não garantia de resultado.</p>
        {selecao && <ApostaDialog key={`${selecao.fixture_id}-${selecao.mercado}`} selecao={selecao} opcoes={opcoesJogo ?? undefined} onClose={() => { setSelecao(null); setOpcoesJogo(null); }} />}
    </section>
  );
}
