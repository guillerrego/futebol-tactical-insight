import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { valorPinnacle } from "@/lib/palpites-dia.functions";
import { linkEvento99 } from "@/lib/odds-99play";

const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

/** "Valor pela Pinnacle": onde a 99play paga 5%+ acima da odd justa da Pinnacle (a casa mais afiada, sem margem). */
export function ValorPinnacle({ esporte, data }: { esporte: "futebol" | "nba"; data: string }) {
  const { userId } = useContaApostas();
  const ler = useServerFn(valorPinnacle);
  const q = useQuery({ queryKey: ["valor-pinnacle", data], queryFn: () => ler({ data: { data } }), enabled: !!userId, staleTime: 10 * 60_000, refetchInterval: 15 * 60_000 });
  const r = q.data && "lista" in q.data ? q.data : null;
  const lista = (r?.lista ?? []).filter((x) => x.esporte === esporte);
  const avisos = r?.avisos ?? [];
  return <section className="mb-6 rounded-xl border-2 border-primary bg-card p-4" aria-label="Valor pela Pinnacle">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold text-foreground">💎 Valor pela Pinnacle</h2>
      <Link to="/desempenho" className="text-xs text-accent underline">Ver no painel →</Link>
    </div>
    <p className="text-xs text-muted-foreground">A Pinnacle é a casa mais precisa do mundo. Aqui aparece onde a 99play paga 5% ou mais acima da odd justa dela (sem a margem) — valor que não depende do modelo do app. {esporte === "futebol" ? "1x2, dupla chance e total de gols nas ligas principais." : "Vencedor e total de pontos."}</p>
    {!userId ? <div className="mt-3"><EntrarApostas /></div>
      : q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Comparando com a Pinnacle…</p>
      : q.isError ? <p role="alert" className="mt-2 text-sm text-destructive">Não foi possível comparar agora. Tente de novo mais tarde.</p>
      : q.data && "semChave" in q.data ? <p className="mt-2 text-sm text-muted-foreground">Falta a chave da The Odds API: crie a conta grátis em the-odds-api.com e guarde a chave nos secrets da Cloudflare com o nome <strong>ODDS_API_KEY</strong>.</p>
      : r && <>
        {avisos.length > 0 && <p className="mt-2 text-xs text-amber-500">{avisos.join(" ")}</p>}
        {lista.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhuma odd da 99play 5%+ acima da Pinnacle agora ({r.comparados} mercados comparados nos dois esportes).</p>
          : <ul className="mt-2 divide-y divide-border">{lista.map((x) => <li key={`${x.fixture}-${x.mercado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0">
              <p className="text-foreground"><strong>{x.mercado}</strong> <span className="ml-1 rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold text-primary">EV +{String(x.ev).replace(".", ",")}%</span></p>
              <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)} · 99play <strong className="text-foreground">{odd(x.odd)}</strong> × justa {odd(x.oddJusta)}</p>
            </div>
            <span className="flex items-center gap-2"><Prob prob={Math.round(x.chance)} />
              {x.evento99 && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a>}
              <BotaoCupom sel={{ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }} /></span>
          </li>)}</ul>}
        <p className="mt-2 text-[11px] text-muted-foreground">Chance = chance justa da Pinnacle. A odd da 99play muda: confira antes de apostar. Odds da Pinnacle renovadas a cada 12 horas para caber no plano grátis{r.cotaRestante !== null ? ` (${r.cotaRestante} consultas restantes no mês)` : ""}.</p>
      </>}
  </section>;
}
