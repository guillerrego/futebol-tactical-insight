import { SeloVelvet, SeloVelvetJogador, TresCasas, useOddsVelvet } from "@/components/OddVelvet";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { confluenciaFutebol, salvarRepetidos } from "@/lib/palpites-dia.functions";
import { candidatos99, linkEvento99, oportunidadesEV, type OportunidadeEV } from "@/lib/odds-99play";
import { cotacoesDupla, cotacoesSimples } from "@/lib/cotacoes";
import { palpitesRepetidos, type ItemConfluencia } from "@/lib/confluencia";

const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

type JogoTela = Parameters<typeof candidatos99>[0][number] & { hora: string; principais?: { nome: string; prob: number }[]; mercados?: { nome: string; prob: number }[] };

/** Futebol: palpites que aparecem em mais de um lugar do app (onde o app tem mais confiança). */
export function PalpitesRepetidos({ data, jogos, lista99, corrigir }: { data: string; jogos: JogoTela[]; lista99: Parameters<typeof candidatos99>[1]; corrigir: (p: number) => number }) {
  const ler = useServerFn(confluenciaFutebol);
  // Enquanto o servidor ainda está calculando (completo = false), pergunta de novo em 1 minuto.
  const q = useQuery({ queryKey: ["confluencia", data], queryFn: () => ler({ data: { data } }), staleTime: 60_000,
    refetchInterval: (qq) => (qq.state.data && !qq.state.data.completo ? 60_000 : 5 * 60_000), retry: 1 });
  const abertos = jogos.filter((j) => !j.placar && Date.parse(j.hora) > Date.now());
  const horaDe = new Map(abertos.map((j) => [j.id, j.hora]));
  const deEV = (o: OportunidadeEV): ItemConfluencia => ({ fixture: o.id, jogo: o.jogo, mercado: o.resultado, chance: o.prob, odd: o.odd, ev: o.ev, evento99: o.eventoId, ...(horaDe.get(o.id) ? { hora: horaDe.get(o.id)! } : {}) });
  const cands = candidatos99(abertos, lista99, corrigir);
  const cot = [...cotacoesSimples(cands, 1), ...cotacoesDupla(cands, 1).flatMap((d) => d.pernas)].map(deEV);
  const card = (min: number, max: number) => abertos.flatMap((j) => [...(j.principais ?? []), ...(j.mercados ?? [])].filter((m) => m.prob >= min && m.prob < max)
    .map((m): ItemConfluencia => ({ fixture: j.id, jogo: `${j.casa} × ${j.fora}`, mercado: m.nome, hora: j.hora, chance: m.prob })));
  const doServidor = (xs: { fixture: number; jogo: string; mercado: string; hora: string; chance: number; odd: number; ev: number; evento99?: number }[]) =>
    xs.filter((x) => Date.parse(x.hora) > Date.now()).map((x): ItemConfluencia => ({ fixture: x.fixture, jogo: x.jogo, mercado: x.mercado, hora: x.hora, chance: x.chance, odd: x.odd, ev: x.ev, ...(x.evento99 ? { evento99: x.evento99 } : {}) }));
  const lista = palpitesRepetidos([
    ["Lista EV+", oportunidadesEV(abertos, lista99, corrigir).map(deEV)],
    ["Cotações", cot],
    ["Certeiras do dia", doServidor(q.data?.certeiras ?? [])],
    ["Odds 1,80–2,20", doServidor(q.data?.oddsAltas ?? [])],
    ["Múltipla 3 a 5", doServidor(q.data?.tresACinco ?? [])],
    ["Card 85%+", card(85, 101)],
    ["Card 75%+", card(75, 85)],
  ]);
  // Guarda os palpites antes dos jogos para as estatísticas (só quando a lista muda e depois de ler o servidor).
  const salvar = useServerFn(salvarRepetidos);
  const ultimo = useRef("");
  // Guarda já com o que o navegador tem (EV+, Cotações, card) e de novo quando chegam as fontes do servidor.
  const alt = useOddsVelvet(lista.map((p) => ({ esporte: "futebol", jogo: p.jogo, mercado: p.mercado, fixture: p.fixture, ...(p.hora ? { hora: p.hora } : {}) })));
  const assinatura = q.isFetching && !q.data ? "" : lista.map((p) => `${p.fixture}|${p.mercado}|${p.fontes.join(",")}`).join(";");
  const [guardados, setGuardados] = useState<number | null>(null);
  useEffect(() => {
    if (!assinatura || assinatura === ultimo.current) return;
    ultimo.current = assinatura;
    const itens = lista.filter((p) => p.hora && p.chance !== undefined).slice(0, 80).map((p) => ({ fixture: p.fixture, jogo: p.jogo, mercado: p.mercado, hora: p.hora!, chance: Math.round(p.chance! * 10) / 10,
      ...(p.odd ? { odd: p.odd } : {}), ...(p.ev !== undefined ? { ev: p.ev } : {}), fontes: p.fontes }));
    if (itens.length) void salvar({ data: { data, itens } }).then((r) => setGuardados(r.guardados)).catch(() => { ultimo.current = ""; });
  }, [assinatura]); // eslint-disable-line react-hooks/exhaustive-deps
  return <section className="mb-6 rounded-xl border-2 border-primary/60 bg-card p-4" aria-label="Palpites que se repetem">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-foreground">🔁 Palpites que se repetem</h2>
      <Link to="/repetidos-estatisticas" className="text-xs text-accent underline">Estatísticas →</Link></div>
    {guardados !== null && guardados > 0 && <p className="text-[11px] text-primary">✓ {guardados} palpite{guardados === 1 ? "" : "s"} de hoje guardado{guardados === 1 ? "" : "s"} para as estatísticas</p>}
    {q.data && !q.data.completo && <p className="text-[11px] text-muted-foreground">Algumas fontes ainda estão sendo calculadas; a lista se completa sozinha em instantes.</p>}
    {q.isError && <p className="text-[11px] text-muted-foreground">Não foi possível ler as Certeiras e as odds altas agora; a lista usa as outras fontes.</p>}
    <p className="text-xs text-muted-foreground">O mesmo palpite aparecendo em mais de um lugar do app (lista EV+, Cotações, Certeiras do dia, Odds 1,80–2,20, Múltipla 3 a 5 e mercados de 75%+ do card). Quanto mais lugares, mais o app confia. Só jogos que ainda não começaram.</p>
    {q.isLoading && <p className="mt-2 animate-pulse text-xs text-muted-foreground">Juntando os palpites de todos os lugares…</p>}
    {lista.length === 0 ? (!q.isLoading && <p className="mt-2 text-sm text-muted-foreground">Nenhum palpite aparece em mais de um lugar agora.</p>)
      : <ul className="mt-2 divide-y divide-border">{lista.map((p) => <li key={`${p.fixture}-${p.mercado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <div className="min-w-0">
          <p className="text-foreground"><strong>{p.mercado}</strong> <span className="ml-1 rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold text-primary">{new Set(p.fontes.map((f) => (f.startsWith("Card") ? "Card" : f))).size} lugares</span></p>
          <p className="text-xs text-muted-foreground">{p.jogo}{p.hora ? ` · ${hora(p.hora)}` : ""}{p.odd ? ` · odd ${odd(p.odd)}` : ""}{p.ev !== undefined ? ` · EV ${p.ev > 0 ? "+" : ""}${p.ev}%` : ""} <TresCasas odd99={null} velvet={alt({ esporte: "futebol", jogo: p.jogo, mercado: p.mercado })} /></p>
          <p className="mt-0.5 flex flex-wrap gap-1">{p.fontes.map((f) => <span key={f} className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{f}</span>)}</p>
        </div>
        <span className="flex items-center gap-2">{p.chance !== undefined && <Prob prob={Math.round(p.chance)} />}
          {p.evento99 && <a href={linkEvento99(p.evento99)} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a>}
          <BotaoCupom sel={{ fixture_id: p.fixture, jogo: p.jogo, mercado: p.mercado, probabilidade: Math.round(p.chance ?? 0) }} /></span>
      </li>)}</ul>}
  </section>;
}
