import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prob } from "@/components/Prob";
import { EntrarApostas, SairApostas, useContaApostas } from "@/components/ContaApostas";
import { alterarResultado, excluirAposta, fechamentoApostas, listarApostas, salvarAposta, salvarMultipla } from "@/lib/apostas.functions";
import { dinheiro, nomesStatus, probMultipla, resultadoAposta, UNIDADE_CENTAVOS, type StatusAposta } from "@/lib/apostas";
import { useCupom } from "@/lib/cupom";
import { apostaNoEsporte, esporteDaAposta, ID_MANUAL, type Esporte } from "@/lib/esporte-aposta";
import { analiseApostas } from "@/lib/calibracao";
import { lucroPorTipo, tipoMercadoFutebol, tipoMercadoNBA } from "@/lib/lucro-por-tipo";

/** Mercado escrito à mão (que o app não reconhece) entra nas estatísticas pelo próprio texto. */
const comTexto = (classificar: (m: string, pernas?: unknown) => string) => (m: string, pernas?: unknown) => {
  const t = classificar(m, pernas);
  return t === "Outros" ? `✍️ ${m.trim().replace(/\s+/g, " ")}` : t;
};
import { clvPct, resumoCLV } from "@/lib/clv";
import { useCalibracao } from "@/lib/use-calibracao";
import { historicoPalpitesDia, palpitesDoDia } from "@/lib/palpites-dia.functions";
import { chaveAposta, chaveSelecoes } from "@/lib/palpites-dia";
import { valorSugerido } from "@/lib/stake";
import { ControleBanca, useBanca } from "@/components/ControleBanca";
import { EscolherMercado } from "@/components/EscolherMercado";

const CHAVE_BANCA = "craque-banca";
function lerBanca() { try { return localStorage.getItem(CHAVE_BANCA) ?? ""; } catch { return ""; } }
function salvarBanca(v: string) { try { localStorage.setItem(CHAVE_BANCA, v); } catch { /* navegador sem armazenamento */ } }

type Busca = { jogo?: string; mercado?: string; prob?: number; fixture?: number; esporte?: Esporte; origem?: "dia" };

export const Route = createFileRoute("/apostas")({
  validateSearch: (s: Record<string, unknown>): Busca => {
    const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.slice(0, 300) : undefined);
    const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : undefined; };
    const out: Busca = {};
    const jogo = texto(s["jogo"]), mercado = texto(s["mercado"]), prob = num(s["prob"]), fixture = num(s["fixture"]);
    if (jogo) out.jogo = jogo;
    if (mercado) out.mercado = mercado;
    if (prob !== undefined && prob <= 100) out.prob = prob;
    if (fixture !== undefined && Number.isInteger(fixture)) out.fixture = fixture;
    if (s["esporte"] === "futebol" || s["esporte"] === "nba") out.esporte = s["esporte"];
    if (s["origem"] === "dia") out.origem = "dia";
    return out;
  },
  head: () => ({ meta: [{ title: "Minhas apostas — Craque IA" }, { name: "description", content: "Registro das suas apostas com a odd real, lucro, ROI e comparação com a chance do app." }] }),
  component: PaginaApostas,
});

const numero = (v: string) => Number(v.replace(/\s/g, "").replace(",", "."));
const decimal = (n: number, casas = 2) => n.toFixed(casas).replace(".", ",");

function PaginaApostas() {
  const { userId, carregando } = useContaApostas();
  const { esporte, origem } = Route.useSearch();
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <header className="mb-6 text-center">
      <Link to="/" search={origem === "dia" ? { aba: "dia" } : esporte === "nba" ? { aba: "nba" } : {}} className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
      <h1 className="mt-2 font-display text-4xl text-foreground">Minhas apostas{origem === "dia" ? " · 🎯 Certeiras do dia" : esporte === "futebol" ? " · ⚽ Futebol" : esporte === "nba" ? " · 🏀 NBA" : ""}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Registre a odd que você realmente pegou e veja se o método dá lucro de verdade.</p>
    </header>
    {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
      : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para registrar apostas. Só você vê as suas.</p><EntrarApostas /></div>
      : <Conteudo />}
  </main>;
}

function Conteudo() {
  const busca = Route.useSearch();
  const queryClient = useQueryClient();
  const listar = useServerFn(listarApostas), salvar = useServerFn(salvarAposta), salvarMult = useServerFn(salvarMultipla), alterar = useServerFn(alterarResultado), excluir = useServerFn(excluirAposta);
  const q = useQuery({ queryKey: ["apostas"], queryFn: () => listar(), refetchInterval: 30_000, refetchOnWindowFocus: true });
  const cupom = useCupom();
  const filtro: Esporte | "todas" = busca.esporte ?? "todas";
  const idManual = busca.fixture ?? ID_MANUAL[filtro === "nba" ? "nba" : "futebol"];
  const [jogo, setJogo] = useState("");
  const [mercado, setMercado] = useState("");
  const [odd, setOdd] = useState("");
  const [valor, setValor] = useState("");
  const [prob, setProb] = useState("");
  const [banca, setBanca] = useState("");
  // Com o controle de banca configurado, a banca do valor sugerido (Kelly) vem dele (banca atual).
  const { resumo: resumoBanca } = useBanca();
  useEffect(() => { if (resumoBanca) setBanca((resumoBanca.bancaAtual / 100).toFixed(2).replace(".", ",")); }, [resumoBanca?.bancaAtual]);
  useEffect(() => { setBanca(lerBanca()); }, []);
  const cal = useCalibracao();
  const fechar = useServerFn(fechamentoApostas);
  const qFech = useQuery({ queryKey: ["apostas", "fechamento"], queryFn: () => fechar(), refetchInterval: 5 * 60_000, refetchOnWindowFocus: true });
  const [erro, setErro] = useState("");
  const [apagar, setApagar] = useState<string | null>(null);
  const atualizar = () => queryClient.invalidateQueries({ queryKey: ["apostas"] });
  // Link antigo com a seleção no endereço: vai para o cupom.
  useEffect(() => {
    if (busca.jogo && busca.mercado) cupom.adicionar([{ fixture_id: idManual, jogo: busca.jogo, mercado: busca.mercado, probabilidade: busca.prob ?? 0 }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function adicionarManual() {
    const p = prob.trim() ? numero(prob) : 0;
    if (!jogo.trim() || !mercado.trim()) { setErro("Preencha o jogo e o mercado da seleção."); return; }
    if (!(p >= 0 && p <= 100)) { setErro("A chance do app vai de 0 a 100."); return; }
    cupom.adicionar([{ fixture_id: idManual, jogo: jogo.trim().slice(0, 300), mercado: mercado.trim().slice(0, 300), probabilidade: p }]);
    setErro(""); setMercado(""); setProb("");
  }

  const selecoes = cupom.lista;
  // Tipo da aposta escolhido pelo usuário (pedido de 13/12/2026): simples (1 seleção) ou múltipla (2+).
  const [tipoAposta, setTipoAposta] = useState<"simples" | "multipla">("simples");
  useEffect(() => { if (selecoes.length > 1) setTipoAposta("multipla"); }, [selecoes.length]);
  const multiplaIncompleta = tipoAposta === "multipla" && selecoes.length < 2;
  const simplesDemais = tipoAposta === "simples" && selecoes.length > 1;
  const jogosRepetidos = selecoes.length > 1 && new Set(selecoes.map((x) => x.fixture_id)).size < selecoes.length;
  const chanceJunta = selecoes.length ? (selecoes.every((x) => x.probabilidade > 0) ? probMultipla(selecoes) : 0) : 0;
  // Chance corrigida pelo histórico de acertos de cada tipo (calibração), usada no valor e no valor sugerido.
  const chanceCorrigida = selecoes.length && selecoes.every((x) => x.probabilidade > 0)
    ? Math.round(selecoes.reduce((p, x) => p * cal.daSelecao(x.fixture_id, x.mercado, x.probabilidade) / 100, 1) * 1000) / 10 : 0;
  const sugestao = valorSugerido(Math.round(numero(banca) * 100), chanceCorrigida, numero(odd));

  const nova = useMutation({
    mutationFn: async () => {
      const o = numero(odd), v = numero(valor);
      if (!selecoes.length) throw new Error("Adicione pelo menos uma seleção.");
      if (!(o > 1)) throw new Error("A odd precisa ser maior que 1 (ex.: 1,85).");
      if (!(v > 0)) throw new Error("Informe o valor apostado em reais.");
      // O valor é guardado em unidades do registro (R$ 25,00), com o valor da unidade salvo junto.
      const unidades = Math.round(v * 100) / UNIDADE_CENTAVOS;
      const [uma] = selecoes;
      if (selecoes.length === 1 && uma) await salvar({ data: { ...uma, unidades, odd: o, status: "pendente" } });
      else await salvarMult({ data: { pernas: selecoes, unidades, odd: o } });
    },
    onSuccess: () => { setErro(""); setOdd(""); setValor(""); cupom.limpar(); void atualizar(); },
    onError: (e) => setErro(e instanceof Error ? e.message : "Não foi possível salvar."),
  });
  const mudar = useMutation({ mutationFn: (x: { id: string; status: StatusAposta }) => alterar({ data: x }), onSettled: () => void atualizar() });
  const remover = useMutation({ mutationFn: (id: string) => excluir({ data: { id } }), onSettled: () => { setApagar(null); void atualizar(); } });

  const todasApostas = q.data ?? [];
  // "4 do dia": só as apostas cujas seleções são exatamente as de um palpite do 4 do dia (qualquer data).
  const doDia = busca.origem === "dia";
  const lerHist = useServerFn(historicoPalpitesDia), lerHoje = useServerFn(palpitesDoDia);
  const hojeBRT = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const qHist = useQuery({ queryKey: ["dia4", "historico"], queryFn: () => lerHist(), enabled: doDia, refetchInterval: 5 * 60_000 });
  const qHoje = useQuery({ queryKey: ["dia4", "hoje-chaves", hojeBRT], queryFn: () => lerHoje({ data: { data: hojeBRT } }), enabled: doDia, refetchInterval: 2 * 60_000 });
  const chavesDia = new Set([...(qHist.data?.dias.flatMap((d) => d.palpites) ?? []), ...(qHoje.data?.palpites ?? [])].map((p) => chaveSelecoes(p.pernas)));
  const apostas = doDia ? todasApostas.filter((x) => chavesDia.has(chaveAposta(x))) : todasApostas.filter((x) => apostaNoEsporte(x, filtro));
  const a = analiseApostas(apostas.map((x) => ({ probabilidade: x.probabilidade, odd: x.odd, valor: resultadoAposta(x).valor, status: x.status })));
  const pendentes = apostas.filter((x) => x.status === "pendente");
  const paraTipo = apostas.map((x) => ({ mercado: x.mercado, pernas: x.pernas, odd: x.odd, valor: resultadoAposta(x).valor, status: x.status }));
  const porTipo = doDia ? lucroPorTipo(paraTipo, (_m, pernas) => (Array.isArray(pernas) && pernas.length > 1 ? "Múltiplas" : "Simples"))
    : filtro === "nba" ? lucroPorTipo(paraTipo, comTexto(tipoMercadoNBA)) : filtro === "futebol" ? lucroPorTipo(paraTipo, comTexto(tipoMercadoFutebol))
    : lucroPorTipo(paraTipo, comTexto((m, p) => { const f = tipoMercadoFutebol(m, p); return f !== "Outros" ? f : tipoMercadoNBA(m, p); }));
  const fech = qFech.data ?? {};
  const clvs = apostas.flatMap((x) => { const f = fech[x.id]; return f?.final ? [clvPct(x.odd, f.odd)] : []; });
  const rClv = resumoCLV(clvs);

  return <div className="space-y-6">
    <ControleBanca />
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold text-foreground">Registrar aposta</h2>
      <div role="tablist" aria-label="Tipo da aposta" className="mt-2 inline-grid grid-cols-2 gap-1 rounded-lg border border-border p-1">
        {([["simples", "🎯 Simples"], ["multipla", "🔗 Múltipla"]] as const).map(([v, t]) => <button key={v} type="button" role="tab" aria-selected={tipoAposta === v} onClick={() => setTipoAposta(v)}
          className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tipoAposta === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{t}</button>)}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{tipoAposta === "multipla"
        ? `Múltipla: adicione 2 ou mais seleções (de um ou vários jogos) e informe a odd total. ${selecoes.length ? `${selecoes.length} ${selecoes.length === 1 ? "seleção" : "seleções"} até agora.` : ""}`
        : "Simples: uma seleção só, com a odd dela."}</p>
      {multiplaIncompleta && <p className="mt-1 text-xs text-amber-500">Falta{selecoes.length ? " mais 1 seleção" : "m 2 seleções"} para a múltipla.</p>}
      {simplesDemais && <p className="mt-1 text-xs text-amber-500">Você tem {selecoes.length} seleções: mude para 🔗 Múltipla ou tire as que sobram.</p>}
      {jogosRepetidos && <p className="mt-1 text-xs text-muted-foreground">Atenção: há seleções do mesmo jogo. Elas tendem a dar certo ou errado juntas, e algumas casas não aceitam.</p>}
      {selecoes.length > 0 && <ul className="mt-3 divide-y divide-border rounded-lg border border-border">{selecoes.map((x) => <li key={`${x.fixture_id}|${x.mercado}`} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
        <div className="min-w-0"><p className="text-foreground">{x.mercado}</p><p className="text-xs text-muted-foreground">{x.jogo}{x.probabilidade > 0 && <> · app <Prob prob={x.probabilidade} /></>}</p></div>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => cupom.remover(x)} aria-label={`Tirar ${x.mercado}`}>Tirar</Button>
      </li>)}</ul>}
      {selecoes.length > 1 && chanceJunta > 0 && <p className="mt-1 text-xs text-muted-foreground">Chance de bater tudo pelo app (se fossem independentes): <strong className="text-foreground">{decimal(chanceJunta, 1)}%</strong></p>}
      <EscolherMercado />
      <details className="mt-3">
        <summary className="cursor-pointer text-sm text-accent">+ Adicionar seleção à mão{filtro === "nba" ? " (NBA)" : " (futebol)"}</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground sm:col-span-2">Jogo<Input value={jogo} onChange={(e) => setJogo(e.target.value)} placeholder="Ex.: Hawks @ Celtics" /></label>
          <label className="text-xs text-muted-foreground">Mercado<Input value={mercado} onChange={(e) => setMercado(e.target.value)} placeholder="Ex.: Jalen Johnson 15+ pontos" /></label>
          <label className="text-xs text-muted-foreground">Chance do app (%) · opcional<Input inputMode="decimal" value={prob} onChange={(e) => setProb(e.target.value)} placeholder="82" /></label>
        </div>
        <Button size="sm" variant="outline" className="mt-2" onClick={adicionarManual}>Adicionar seleção</Button>
      </details>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-muted-foreground">{selecoes.length > 1 ? "Odd total da múltipla" : "Odd que você pegou"}<Input inputMode="decimal" value={odd} onChange={(e) => setOdd(e.target.value)} placeholder="1,85" /></label>
        <label className="text-xs text-muted-foreground">Valor apostado (R$)<Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="20,00" /></label>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-muted-foreground">Sua banca (R$) · fica só neste aparelho<Input inputMode="decimal" value={banca} onChange={(e) => { setBanca(e.target.value); salvarBanca(e.target.value); }} placeholder="1000,00" /></label>
        <div className="self-end text-xs text-muted-foreground">{!(numero(banca) > 0) ? "Informe a banca para ver o valor sugerido."
          : !selecoes.length || !(numero(odd) > 1) ? "Coloque as seleções e a odd para ver o valor sugerido."
          : !sugestao ? "Sem chance do app nas seleções: sem valor sugerido."
          : sugestao.centavos === 0 ? <span className="text-destructive">Pela chance corrigida, essa odd não tem valor: o sugerido é <strong>não apostar</strong>.</span>
          : <span className="flex flex-wrap items-center gap-2">Valor sugerido: <strong className="text-base text-foreground">{dinheiro(sugestao.centavos)}</strong> ({decimal(sugestao.fracao, 1)}% da banca)<Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setValor(decimal(sugestao.centavos / 100))}>Usar</Button></span>}</div>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">Valor sugerido = 1/4 do critério de Kelly pela chance corrigida, no máximo 2% da banca. Aposta com mais vantagem pede um pouco mais; sem vantagem, nada.</p>
      {numero(odd) > 1 && <p className="mt-2 text-xs text-muted-foreground">Com odd {decimal(numero(odd))}, você precisa acertar mais de <strong className="text-foreground">{decimal(100 / numero(odd), 1)}%</strong> das vezes para ter lucro.{chanceCorrigida > 0 && (() => { const c = chanceCorrigida; const bruta = selecoes.length > 1 ? chanceJunta : selecoes[0]?.probabilidade ?? 0; return <> O app diz {decimal(bruta, 1)}%{Math.abs(bruta - c) >= 0.5 ? <> (corrigida pelo histórico: <strong className="text-foreground">{decimal(c, 1)}%</strong>)</> : null}: {c > 100 / numero(odd) ? <span className="text-primary">aposta com valor (EV+), se a chance estiver certa.</span> : <span className="text-destructive">a odd paga menos do que a chance vale.</span>}</>; })()}</p>}
      {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={nova.isPending || !selecoes.length || multiplaIncompleta || simplesDemais} onClick={() => nova.mutate()}>{nova.isPending ? "Salvando…" : tipoAposta === "multipla" ? `Salvar múltipla (${selecoes.length} seleções)` : "Salvar aposta simples"}</Button>
        {selecoes.length > 0 && <Button variant="ghost" onClick={cupom.limpar}>Limpar seleções</Button>}
      </div>
    </section>

    {q.isLoading ? <p className="text-center text-muted-foreground">Carregando suas apostas…</p>
      : q.isError ? <p className="text-center text-destructive">Não foi possível carregar suas apostas.</p>
      : <>
        <section className="grid gap-3 sm:grid-cols-3">
          <Cartao titulo="Lucro" valor={dinheiro(a.lucro)} cor={a.lucro > 0 ? "text-primary" : a.lucro < 0 ? "text-destructive" : ""} detalhe={`${dinheiro(a.apostado)} apostados em ${a.resolvidas} apostas resolvidas`} />
          <Cartao titulo="ROI" valor={a.roi === null ? "—" : `${a.roi > 0 ? "+" : ""}${decimal(a.roi, 1)}%`} cor={a.roi !== null && a.roi > 0 ? "text-primary" : a.roi !== null && a.roi < 0 ? "text-destructive" : ""} detalhe="Lucro dividido pelo valor apostado" />
          <Cartao titulo="Acerto" valor={a.acerto === null ? "—" : `${decimal(a.acerto, 1)}%`} detalhe={a.empate === null ? "—" : `Para empatar com as odds pegas: ${decimal(a.empate, 1)}%`} />
        </section>
        {a.chanceMedia !== null && <p className="text-sm text-muted-foreground">Nas apostas com chance do app: o app dizia em média <strong className="text-foreground">{decimal(a.chanceMedia, 1)}%</strong>. Se essas chances estivessem certas, o lucro esperado seria <strong className={a.lucroEsperado >= 0 ? "text-primary" : "text-destructive"}>{dinheiro(a.lucroEsperado)}</strong>. Compare com o lucro real acima.</p>}
        {a.resolvidas > 0 && a.resolvidas < 300 && <p className="text-xs text-muted-foreground">Com menos de umas 300 apostas, o resultado ainda pode ser sorte (para o bem ou para o mal).</p>}
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-semibold text-foreground">CLV · você bate a odd de fechamento?</h2>
          <p className="text-xs text-muted-foreground">Compara a odd que você pegou com a última odd da 99play antes do início do jogo (apostas simples de mercados com odd na 99play: futebol, totais e pontos de time da NBA). Pegar odd melhor que o fechamento com frequência é o melhor sinal de vantagem real, mesmo antes de ter muitas apostas.</p>
          {!rClv ? <p className="mt-2 text-sm text-muted-foreground">Ainda sem apostas com odd de fechamento. Ela é guardada enquanto o app lê as odds antes do jogo (abra a lista do esporte perto do início).</p>
            : <p className="mt-2 text-sm text-foreground">CLV médio <strong className={rClv.media > 0 ? "text-primary" : rClv.media < 0 ? "text-destructive" : ""}>{rClv.media > 0 ? "+" : ""}{decimal(rClv.media, 1)}%</strong> · odd melhor que o fechamento em <strong>{rClv.bateu} de {rClv.apostas}</strong> ({decimal(rClv.pctBateu, 1)}%). {rClv.apostas < 50 ? "Com menos de 50 apostas, ainda é cedo." : rClv.media > 1 ? "Bom sinal: você costuma pegar odds melhores que o mercado final." : rClv.media < -1 ? "Sinal ruim: o mercado costuma ir contra você depois que aposta." : "Perto de zero: sem vantagem clara sobre o fechamento."}</p>}
        </section>
        {porTipo.length > 0 && <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-semibold text-foreground">Lucro por tipo de mercado</h2>
          <p className="text-xs text-muted-foreground">Mostra onde você ganha e onde perde. Tipos com prejuízo e 30+ apostas são candidatos a cortar. Só apostas resolvidas (sem anuladas). Mercado escrito à mão que o app não reconhece aparece com ✍️ e o próprio texto.</p>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[440px] text-left text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="py-2 pr-3">Tipo</th><th className="pr-3 text-right">Apostas</th><th className="pr-3 text-right">Acerto</th><th className="pr-3 text-right">Lucro</th><th className="text-right">ROI</th></tr></thead>
            <tbody>{porTipo.map((g) => <tr key={g.tipo} className="border-t border-border text-foreground">
              <td className="py-2 pr-3">{g.tipo}</td>
              <td className="pr-3 text-right">{g.resolvidas}</td>
              <td className="pr-3 text-right">{decimal(g.acerto, 1)}%</td>
              <td className={`pr-3 text-right font-semibold ${g.lucro > 0 ? "text-primary" : g.lucro < 0 ? "text-destructive" : ""}`}>{g.lucro > 0 ? "+" : ""}{dinheiro(g.lucro)}</td>
              <td className={`text-right ${g.roi > 0 ? "text-primary" : g.roi < 0 ? "text-destructive" : ""}`}>{g.roi > 0 ? "+" : ""}{decimal(g.roi, 1)}%{g.resolvidas < 30 ? <span className="ml-1 text-xs text-muted-foreground">· poucas</span> : null}</td>
            </tr>)}</tbody>
          </table></div>
        </section>}

        <section>
          <h2 className="mb-2 font-semibold text-foreground">{doDia ? "Apostas das Certeiras do dia" : filtro === "futebol" ? "Apostas de futebol" : filtro === "nba" ? "Apostas de NBA" : "Todas as apostas"} ({apostas.length}){pendentes.length ? ` · ${pendentes.length} pendentes` : ""}</h2>
          {apostas.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma aposta registrada ainda.</p>
            : <ul className="divide-y divide-border rounded-xl border border-border bg-card">{apostas.map((x) => {
              const r = resultadoAposta(x);
              return <li key={x.id} className="space-y-2 p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0"><p className="text-foreground">{x.mercado}</p><p className="text-xs text-muted-foreground">{filtro === "todas" || esporteDaAposta(x) === "mista" ? <span className="mr-1 rounded bg-accent/15 px-1 text-foreground">{({ futebol: "⚽", nba: "🏀", mista: "⚽+🏀" } as const)[esporteDaAposta(x)]}</span> : null}{x.jogo} · {new Date(x.criado_em).toLocaleDateString("pt-BR")} · odd {decimal(x.odd)} · {dinheiro(r.valor)}{x.probabilidade > 0 && <> · app <Prob prob={x.probabilidade} /></>}{fech[x.id] && (() => { const f = fech[x.id]!; const c = clvPct(x.odd, f.odd); return <> · {f.final ? "fechou" : "agora"} {decimal(f.odd)} <span className={c > 0 ? "text-primary" : c < 0 ? "text-destructive" : ""}>({f.final ? "CLV " : ""}{c > 0 ? "+" : ""}{decimal(c, 1)}%)</span></>; })()}</p></div>
                  <span className={x.status === "ganhou" ? "font-semibold text-primary" : x.status === "perdeu" ? "font-semibold text-destructive" : "text-muted-foreground"}>{x.status === "pendente" ? "Pendente" : `${nomesStatus[x.status as StatusAposta]} · ${r.lucro >= 0 ? "+" : ""}${dinheiro(r.lucro)}`}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(["ganhou", "perdeu", "anulada", "pendente"] as const).filter((s) => s !== x.status).map((s) => <Button key={s} size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={mudar.isPending} onClick={() => mudar.mutate({ id: x.id, status: s })}>{nomesStatus[s]}</Button>)}
                  {apagar === x.id
                    ? <Button size="sm" variant="destructive" className="h-7 px-2 text-xs" disabled={remover.isPending} onClick={() => remover.mutate(x.id)}>Confirmar exclusão</Button>
                    : <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => setApagar(x.id)}>Excluir</Button>}
                </div>
              </li>;
            })}</ul>}
          <p className="mt-2 text-xs text-muted-foreground">Apostas postas no cupom pelos jogos do app são conferidas sozinhas: futebol duas horas após o início, NBA assim que a ESPN marca o jogo como encerrado (simples e múltiplas do mesmo esporte). As lançadas à mão, as que misturam futebol e NBA e múltiplas com jogador que não entrou em quadra você marca como Ganhou, Perdeu ou Anulada.</p>
        </section>
        <div className="text-center"><SairApostas /></div>
      </>}
  </div>;
}

function Cartao({ titulo, valor, detalhe, cor = "" }: { titulo: string; valor: string; detalhe: string; cor?: string }) {
  return <div className="rounded-xl border border-border bg-card p-4 text-center">
    <p className="text-xs text-muted-foreground">{titulo}</p>
    <p className={`mt-1 text-2xl font-bold text-foreground ${cor}`}>{valor}</p>
    <p className="text-xs text-muted-foreground">{detalhe}</p>
  </div>;
}

