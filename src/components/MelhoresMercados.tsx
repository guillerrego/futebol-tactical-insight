import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { melhoresMercadosDia } from "@/lib/palpites-dia.functions";
import { linkEvento99 } from "@/lib/odds-99play";
import { PalitosFutebol } from "@/components/GraficoPalitos";
import { palitosEspeciais } from "@/lib/palitos-especiais.functions";
import type { Ultimos } from "@/lib/ultimos";
import { SeloVelvet, useOddsVelvet } from "@/components/OddVelvet";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const num = (n: number, d = 2) => n.toFixed(d).replace(".", ",");

/** Futebol "🏆 Melhores mercados do dia": ranking dos tipos de mercado pelos palpites com chance 70%+ e EV 5%+. */
export function MelhoresMercados({ data, jogos }: { data: string; jogos?: { id: number; casa: string; fora: string; ultimosCasa?: Ultimos; ultimosFora?: Ultimos }[] }) {
  const { userId } = useContaApostas();
  const buscar = useServerFn(melhoresMercadosDia);
  // Abre sozinho (logado) para os palpites bons entrarem nas estatísticas antes dos jogos.
  const m = useQuery({ queryKey: ["melhores-mercados", data], queryFn: () => buscar({ data: { data } }), enabled: !!userId, staleTime: 5 * 60_000, refetchOnWindowFocus: false });
  const r = m.data && "ranking" in m.data ? m.data : null;
  // 1º tempo, escanteios e cartões: detalhe dos últimos jogos de cada time (lido sob demanda, guardado no servidor).
  const lerEsp = useServerFn(palitosEspeciais);
  const fixturesEsp = [...new Set((r?.ranking ?? []).flatMap((l) => l.bons).filter((x) => /^(1º tempo|2º tempo|Escanteios|Cartões)/.test(x.mercado)).map((x) => x.fixture))].slice(0, 12);
  const esp = useQuery({ queryKey: ["palitos-esp", fixturesEsp.join(",")], queryFn: () => lerEsp({ data: { fixtures: fixturesEsp } }), enabled: fixturesEsp.length > 0, staleTime: 30 * 60_000, retry: 1,
    // Faltou detalhe (limite por minuto da API): pergunta de novo em 90 s; o que já veio fica guardado no servidor.
    refetchInterval: (q) => (Object.values(q.state.data ?? {}).some((x) => x.incompleto) ? 90_000 : false) });
  const velvet = useOddsVelvet((r?.ranking ?? []).flatMap((l) => l.bons.map((x) => ({ ...x, esporte: "futebol" }))));
  return <section className="mb-6 rounded-xl border-2 border-accent/50 bg-card p-4" aria-label="Melhores mercados do dia">
    <div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-foreground">🏆 Melhores mercados do dia</h2>
      <Link to="/mercados-estatisticas" className="text-xs text-accent underline">Estatísticas →</Link></div>
    <p className="text-xs text-muted-foreground">Mostra qual tipo de mercado está melhor hoje (gols, escanteios, cartões, ambos marcam, resultado…), contando quantos palpites de cada tipo têm chance de 70%+ e valor (EV de 5%+) pela odd da 99play.</p>
    {!userId ? <div className="mt-3"><EntrarApostas /></div> : <>
      <Button className="mt-3" size="sm" variant="outline" disabled={m.isFetching} onClick={() => void m.refetch()}>{m.isFetching ? "Analisando… (pode levar alguns segundos)" : "Atualizar"}</Button>
      {m.isError && <p role="alert" className="mt-2 text-sm text-destructive">Não foi possível analisar agora. Tente de novo.</p>}
      {m.data && "erro" in m.data && <p className="mt-2 text-sm text-muted-foreground">{m.data.erro}</p>}
      {r && <ol className="mt-3 space-y-3">{(r.ranking ?? []).map((l, i) => <li key={l.tipo} className={`rounded-lg border p-3 ${i === 0 && l.totalBons ? "border-primary bg-primary/10" : "border-border"}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold text-foreground">{i + 1}º {l.tipo}</p>
          <p className="text-xs text-muted-foreground">{l.totalBons ? <><strong className="text-primary">{l.totalBons}</strong> {l.totalBons === 1 ? "palpite bom" : "palpites bons"} · chance média {num(l.chanceMedia, 0)}% · EV médio +{num(l.evMedio, 0)}%</> : "nenhum palpite bom"} · {l.comOdd} com odd</p>
        </div>
        {l.bons.length > 0 && <ul className="mt-2 divide-y divide-border">{l.bons.map((x) => <li key={`${x.fixture}-${x.mercado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0">
            <p className="text-foreground"><strong>{x.mercado}</strong></p>
            <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)} · odd {num(x.odd)} · EV +{x.ev}% <SeloVelvet odd99={x.odd} velvet={velvet({ ...x, esporte: "futebol" })} /></p>
            {x.detalhe && <p className="text-[11px] text-muted-foreground">{x.detalhe}</p>}
            {(() => { const j = jogos?.find((g) => g.id === x.fixture); const e = esp.data?.[x.fixture]; return j ? <PalitosFutebol mercado={x.mercado} casa={j.casa} fora={j.fora} {...(j.ultimosCasa ? { ultimosCasa: j.ultimosCasa } : {})} {...(j.ultimosFora ? { ultimosFora: j.ultimosFora } : {})} {...(e ? { especiais: e } : {})} /> : null; })()}
          </div>
          <span className="flex items-center gap-2"><Prob prob={Math.round(x.chance)} />
            <BotaoCupom sel={{ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }} className="h-8" />
            {x.evento99 && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a>}</span>
        </li>)}</ul>}
        {l.totalBons > l.bons.length && <p className="mt-1 text-[11px] text-muted-foreground">Mostrando os 5 de maior chance.</p>}
      </li>)}</ol>}
      {r && <p className="mt-2 text-[11px] text-muted-foreground">{r.jogos} jogos analisados, só os que ainda não começaram. Os palpites bons ficam guardados para as estatísticas. Confira as odds na 99play antes de apostar. Sem garantia de retorno.</p>}
    </>}
  </section>;
}
