import { useEffect, useState } from "react";
import { ev } from "@/lib/odds";

type Linha = { linha: number; mais: number; menos: number };
function OddEV({ prob, o }: { prob: number; o?: { odd: number; casa: string } | undefined }) {
  if (!o || ev(prob, o.odd) <= 0) return null;
  return <span className="ml-1 rounded bg-destructive px-1.5 text-xs font-bold text-destructive-foreground">@{o.odd.toFixed(2).replace(".", ",")} {o.casa} · EV+{ev(prob, o.odd)}%</span>;
}
function Linhas({ l, pequeno, odds, chave }: { l: Linha[]; pequeno?: boolean; odds?: Record<string, { odd: number; casa: string }> | undefined; chave: (lado: string, linha: number) => string }) {
  return (
    <div className={`mt-2 grid gap-1.5 ${pequeno ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-6"}`}>
      {l.map((x) => {
        const mais = x.mais >= x.menos;
        const forte = Math.max(x.mais, x.menos) >= 85;
        return (
          <div key={x.linha} className={`rounded border p-1 text-center text-xs ${forte ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
            <div className="font-bold">{mais ? "Mais" : "Menos"} {String(x.linha).replace(".", ",")}</div>
            <div className={`font-display leading-none ${pequeno ? "text-base" : "text-lg"}`}>{mais ? x.mais : x.menos}%</div>
            {(() => { const lado = mais ? "Mais" : "Menos"; const p = mais ? x.mais : x.menos; const o = odds?.[chave(lado, x.linha)];
              return o && ev(p, o.odd) > 0 ? <div className="mt-0.5 rounded bg-destructive px-0.5 text-[10px] font-bold text-destructive-foreground">@{o.odd.toFixed(2).replace(".", ",")} {o.casa} EV+{ev(p, o.odd)}%</div> : null; })()}
            {!pequeno && <div className={forte ? "opacity-80" : "text-muted-foreground"}>{mais ? "menos" : "mais"} {mais ? x.menos : x.mais}%</div>}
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

  useEffect(() => {
    setJogos(null); setErro("");
    fetch(`/api/jogos?data=${data}`).then((r) => r.json())
      .then((j) => (j.erro ? setErro(j.erro) : setJogos(j.jogos)))
      .catch(() => setErro("Erro de conexão."));
  }, [data]);

  return (
    <section>
        {comData && (
          <div className="mb-6 text-center">
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="field mx-auto w-48" />
          </div>
        )}
        {erro && <p className="text-center text-destructive">{erro}</p>}
        {!jogos && !erro && <p className="animate-pulse text-center text-muted-foreground">Calculando probabilidades…</p>}
        {jogos?.length === 0 && <p className="text-center text-muted-foreground">Nenhum jogo dos seus campeonatos nesta data.</p>}
        {jogos && jogos.length > 0 && (() => {
          const top = jogos.filter((j) => !j.placar).flatMap((j) => {
            const vistos = new Set<string>();
            return [...(j.principais ?? []), ...j.mercados].filter((m) => m.prob >= 75 && !vistos.has(m.nome) && vistos.add(m.nome))
              .map((m) => ({ ...m, jogo: `${j.casa} × ${j.fora}`, id: j.id, odd: j.oddsMercados?.[m.nome] }));
          }).sort((a, b) => b.prob - a.prob);
          return top.length > 0 && (
            <div className="mb-6 rounded-2xl border-2 border-accent bg-card p-4 text-card-foreground">
              <p className="font-display text-xl uppercase">Melhores opções do dia (75%+)</p>
              <ol className="mt-2 divide-y divide-border">
                {top.map((m, i) => (
                  <li key={`${m.id}-${m.nome}`} className="flex flex-wrap items-center gap-x-2 py-1.5 text-sm">
                    <span className="w-6 text-muted-foreground">{i + 1}.</span>
                    <span className="font-display text-lg">{m.prob}%</span>
                    <strong>{m.nome}</strong>
                    <span className="text-muted-foreground">· {m.jogo}</span>
                    <OddEV prob={m.prob} o={m.odd} />
                  </li>
                ))}
              </ol>
            </div>
          );
        })()}
        <div className="space-y-3">
          {jogos?.map((j) => {
            const opcoes = [["casa", j.casa], ["empate", "Empate"], ["fora", j.fora]] as const;
            return (
              <article key={j.id} className="rounded-2xl border border-border bg-card p-5 text-card-foreground">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{j.liga}</span>
                  <span>{j.placar ? `Encerrado · ${j.placar}` : new Date(j.hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span>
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
                      {j.previsaoGols.linhas && <Linhas l={j.previsaoGols.linhas} odds={j.oddsMercados} chave={(lado, n) => `${lado} de ${n} gols`} />}
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {([[j.casa, j.previsaoGols.timeCasa, j.previsaoGols.linhasCasa], [j.fora, j.previsaoGols.timeFora, j.previsaoGols.linhasFora]] as const).map(([nome, f, ls]) => f && (
                          <div key={nome} className="rounded border border-border p-2 text-sm">
                            <div className="truncate text-xs text-muted-foreground">{nome}</div>
                            <div><span className="font-display text-xl">{f.provavel}</span> gol{f.provavel === 1 ? "" : "s"} (mais provável)</div>
                            <div className="text-xs text-muted-foreground">entre {f.min} e {f.max} ({f.chance}%) · média {f.media}</div>
                            {ls && <Linhas l={ls} pequeno odds={j.oddsMercados} chave={(lado, n) => `${nome}: ${lado} de ${n}`} />}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {j.principais?.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {j.principais.map((m) => (
                        <span key={m.nome} className="rounded-full bg-primary px-3 py-1 text-sm text-primary-foreground">
                          {m.nome} · <strong>{m.prob}%</strong><OddEV prob={m.prob} o={j.oddsMercados?.[m.nome]} />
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
                </div>
                <div className="mt-3">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Melhores mercados (75%+)</p>
                  {j.mercados.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {j.mercados.map((m) => (
                        <span key={m.nome} className="rounded-full border border-accent bg-accent/15 px-3 py-1 text-sm">
                          {m.nome} · <strong>{m.prob}%</strong><OddEV prob={m.prob} o={j.oddsMercados?.[m.nome]} />
                        </span>
                      ))}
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
    </section>
  );
}
