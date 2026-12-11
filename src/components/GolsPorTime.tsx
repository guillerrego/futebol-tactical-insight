import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { melhorMaisMenosTime, type LinhaGols, CHANCE_MIN_GOLS_TIME } from "@/lib/gols-time";

type JogoGols = { id: number; casa: string; fora: string; hora: string; placar: string | null; previsaoGols?: { casa: number; fora: number; linhasCasa?: LinhaGols[]; linhasFora?: LinhaGols[] } | null };
const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const n = (x: number) => String(x).replace(".", ",");

/** Futebol: para cada time, a maior possibilidade de "mais" e de "menos" gols (previsaoGols: linhasCasa/linhasFora). */
export function GolsPorTime({ jogos }: { jogos: JogoGols[] }) {
  const abertos = jogos.filter((j) => !j.placar && Date.parse(j.hora) > Date.now() && j.previsaoGols?.linhasCasa?.length && j.previsaoGols.linhasFora?.length)
    .sort((a, b) => a.hora.localeCompare(b.hora));
  const times = abertos.flatMap((j) => ([[j.casa, j.previsaoGols!.casa, j.previsaoGols!.linhasCasa!], [j.fora, j.previsaoGols!.fora, j.previsaoGols!.linhasFora!]] as const)
    .map(([time, esperado, linhas]) => ({ j, time, esperado, ...melhorMaisMenosTime(linhas) })));
  const top = (lado: "mais" | "menos") => [...times].filter((t) => t[lado] && t[lado]!.chance >= CHANCE_MIN_GOLS_TIME && (lado === "menos" || t[lado]!.linha >= 1.5))
    .sort((a, b) => b[lado]!.chance - a[lado]!.chance).slice(0, 8);
  const Escolha = ({ t, lado }: { t: (typeof times)[number]; lado: "mais" | "menos" }) => {
    const e = t[lado];
    if (!e) return null;
    const mercado = `${t.time}: ${lado === "mais" ? "Mais" : "Menos"} de ${e.linha} gols`;
    return <span className="flex items-center gap-1.5">
      <span className={lado === "mais" ? "text-primary" : "text-accent"}>{lado === "mais" ? "Mais" : "Menos"} de {n(e.linha)}</span>
      <Prob prob={e.chance} />
      <BotaoCupom sel={{ fixture_id: t.j.id, jogo: `${t.j.casa} × ${t.j.fora}`, mercado, probabilidade: e.chance }} />
    </span>;
  };
  return <section className="mb-6 rounded-xl border border-border bg-card p-4" aria-label="Mais e menos gols de cada time">
    <h2 className="font-semibold text-foreground">⚽ Mais e menos gols de cada time</h2>
    <p className="text-xs text-muted-foreground">Para cada time: o "mais de" mais alto e o "menos de" mais baixo que ainda têm {CHANCE_MIN_GOLS_TIME}% ou mais de chance (sem nenhum, o de maior chance). Chances do modelo do app (gols esperados da previsão com a análise em pontos, misturados com os últimos jogos e os desfalques); a 99play não mostra odd de gols por time para o app — confira a odd antes.</p>
    {abertos.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhum jogo ainda por começar com previsão de gols.</p> : <>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {(["mais", "menos"] as const).map((lado) => <div key={lado} className="rounded-lg border border-border p-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Maiores chances de {lado === "mais" ? "MAIS" : "MENOS"} gols do dia</p>
          {top(lado).length === 0 ? <p className="mt-1 text-xs text-muted-foreground">Nenhuma com {CHANCE_MIN_GOLS_TIME}%+.</p>
            : <ul className="mt-1 divide-y divide-border">{top(lado).map((t) => <li key={`${t.j.id}-${t.time}`} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
              <span className="min-w-0"><strong className="text-foreground">{t.time}</strong><span className="block text-[11px] text-muted-foreground">{t.j.casa} × {t.j.fora} · {hora(t.j.hora)}</span></span>
              <Escolha t={t} lado={lado} /></li>)}</ul>}
        </div>)}
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-semibold text-accent">Todos os jogos ▸</summary>
        <ul className="mt-2 space-y-2">{abertos.map((j) => <li key={j.id} className="rounded-lg border border-border p-2 text-sm">
          <p className="font-semibold text-foreground">{j.casa} × {j.fora} <span className="text-xs font-normal text-muted-foreground">· {hora(j.hora)}</span></p>
          {times.filter((t) => t.j.id === j.id).map((t) => <div key={t.time} className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <span className="text-foreground">{t.time} <span className="text-[11px] text-muted-foreground">(~{n(t.esperado)} gols)</span></span>
            <span className="flex flex-wrap items-center gap-3"><Escolha t={t} lado="mais" /><Escolha t={t} lado="menos" /></span>
          </div>)}
        </li>)}</ul>
      </details>
    </>}
  </section>;
}
