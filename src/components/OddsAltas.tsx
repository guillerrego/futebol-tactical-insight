import { SeloVelvet, SeloVelvetJogador, useOddsVelvet } from "@/components/OddVelvet";
import { temValor } from "@/lib/ev-minimo";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { coberturaIAOddsAltas, oddsAltas, palpiteIAOddsAltas, type CoberturaIA, type RespostaIAOddsAltas } from "@/lib/palpites-dia.functions";
import { linkEvento99 } from "@/lib/odds-99play";
import { multiplaEscanteios } from "@/lib/palpites-dia";
import { useCupom } from "@/lib/cupom";
import { useNavigate } from "@tanstack/react-router";

const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

/** "Odds de 1,80 a 2,20": mercados com odd real da 99play nessa faixa e a chance de bater pelo app, do melhor valor para o pior. */
export function OddsAltas({ esporte, data }: { esporte: "futebol" | "nba"; data: string }) {
  const [aberto, setAberto] = useState(false);
  const [soValor, setSoValor] = useState(true);
  const { userId } = useContaApostas();
  const ler = useServerFn(oddsAltas);
  const q = useQuery({ queryKey: ["odds-altas", data, userId], queryFn: () => ler({ data: { data } }), enabled: aberto && !!userId, refetchInterval: 5 * 60_000 });
  const lista = (q.data?.lista ?? []).filter((x) => x.esporte === esporte && (!soValor || temValor(x.ev)));
  const multipla = multiplaEscanteios(lista);
  const cupom = useCupom();
  const alt = useOddsVelvet(lista.map((x) => ({ esporte, jogo: x.jogo, hora: x.hora, mercado: x.mercado, fixture: x.fixture })));
  const navegar = useNavigate();
  const pedirIA = useServerFn(palpiteIAOddsAltas);
  const ia = useMutation({ mutationFn: () => pedirIA({ data: { data, soValor } }) });
  const pedirCobertura = useServerFn(coberturaIAOddsAltas);
  const cob = useMutation({ mutationFn: () => pedirCobertura({ data: { data, soValor } }) });
  const respIA = ia.data && "itens" in ia.data ? ia.data : null;
  const daIA = (x: { fixture: number; mercado: string }) => respIA?.itens.find((i) => i.fixture === x.fixture && i.mercado === x.mercado);
  const melhorIA = (x: { fixture: number; mercado: string }) => !!respIA?.melhores.some((i) => i.fixture === x.fixture && i.mercado === x.mercado);
  return <section className="mb-6 rounded-xl border border-border bg-card p-4" aria-label="Odds de 1,80 a 2,20">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold text-foreground">Odds de 1,80 a 2,20 · chance de bater</h2>
      {!aberto && <Button size="sm" onClick={() => setAberto(true)}>Procurar</Button>}
    </div>
    <p className="text-xs text-muted-foreground">Só escanteios, 1x2 (vitória/empate) e dupla chance. Mercados da 99play com odd entre 1,80 e 2,20 e a chance de bater segundo o app (modelo + confronto direto + histórico de acertos, misturado com a chance da odd). Ordem: maior valor (EV) primeiro.</p>
    {!aberto ? null : !userId ? <div className="mt-2 space-y-2"><p className="text-sm text-muted-foreground">Entre na sua conta (usa as odds da 99play).</p><EntrarApostas /></div>
      : q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Procurando odds altas… pode levar até um minuto.</p>
      : q.isError ? <p className="mt-2 text-sm text-destructive">Não foi possível procurar agora. Tente de novo.</p>
      : <>
        <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={soValor} onChange={(e) => { setSoValor(e.target.checked); ia.reset(); cob.reset(); }} /> Só as com valor (EV de 5% ou mais)</label>
        {esporte === "futebol" && lista.length > 0 && <CaixaIA pedir={() => ia.mutate()} carregando={ia.isPending} erro={ia.isError ? "Não foi possível falar com a IA agora." : ia.data && "erro" in ia.data ? ia.data.erro : null} resp={respIA} />}
        {multipla && <div className="mt-3 rounded-lg border-2 border-primary bg-primary/10 p-3">
          <h3 className="text-sm font-semibold text-foreground">Múltipla de 3 · 2 escanteios + 1 dupla chance</h3>
          <ul className="mt-1 divide-y divide-border">{multipla.pernas.map((x) => <li key={`${x.fixture}-${x.mercado}`} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
            <span className="min-w-0 text-foreground"><strong>{x.mercado}</strong> <span className="text-xs text-muted-foreground">· {x.jogo} · {hora(x.hora)}</span>{x.detalhe && <span className="block text-[11px] text-muted-foreground">{x.detalhe}</span>}</span>
            <span className="text-xs text-muted-foreground">odd {odd(x.odd)} <SeloVelvet odd99={x.odd} velvet={alt({ esporte, jogo: x.jogo, mercado: x.mercado })} /> · <Prob prob={Math.round(x.chance)} /></span>
            <LinhaIA p={daIA(x)} chanceApp={x.chance} melhor={melhorIA(x)} />
          </li>)}</ul>
          {respIA?.multipla && <p className={`mt-1 text-xs ${respIA.multipla.veredito === "aposto" ? "text-primary" : "text-muted-foreground"}`}><strong>IA na múltipla: {respIA.multipla.veredito === "aposto" ? "aposta" : "passa"}</strong> · {respIA.multipla.motivo}</p>}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-sm">
            <span className="text-foreground">Odd total <strong className="text-lg text-primary">{odd(multipla.odd)}</strong> · chance de bater tudo <strong><Prob prob={multipla.chance} /></strong></span>
            <Button size="sm" variant="outline" onClick={() => { cupom.adicionar(multipla.pernas.map((x) => ({ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }))); void navegar({ to: "/apostas", search: { esporte } }); }}>Levar para o cupom</Button>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">As 2 de escanteios e a de dupla chance (ou 1x2, se não houver) de maior chance, cada uma de um jogo{soValor ? ", só as com valor" : ""}.{multipla.completada ? " Faltou opção de algum tipo hoje: completada com a próxima de maior chance." : ""} Escanteios calculados com as estatísticas dos dois times no campeonato. Com odds perto de 2 cada, a chance de acertar as 3 é baixa.</p>
          <Coberturas pedir={() => cob.mutate()} carregando={cob.isPending} erro={cob.isError ? "Não foi possível falar com a IA agora." : cob.data && "erro" in cob.data ? cob.data.erro : null}
            resp={cob.data && "coberturas" in cob.data ? cob.data : null}
            levar={(c) => { cupom.adicionar(c.pernas.map((x) => ({ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }))); void navegar({ to: "/apostas", search: { esporte } }); }} />
        </div>}
        {lista.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{soValor ? "Nenhuma odd de 1,80 a 2,20 com valor agora. Desmarque \"Só as que têm valor\" para ver todas." : "Nenhuma odd de 1,80 a 2,20 encontrada nos jogos que ainda não começaram."}</p>
          : <ul className="mt-2 divide-y divide-border">{lista.map((x) => <li key={`${x.fixture}-${x.mercado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0">
              <p className="text-foreground"><strong>{x.mercado}</strong> · odd <span className="font-semibold text-primary">{odd(x.odd)}</span> <SeloVelvet odd99={x.odd} velvet={alt({ esporte, jogo: x.jogo, mercado: x.mercado })} /></p>
              <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}{x.confronto ? ` · ${x.confronto}` : ""}</p>
              {x.detalhe && <p className="text-[11px] text-muted-foreground">{x.detalhe}</p>}
              {x.jogo99 && <p className="text-[11px] text-muted-foreground">Odd lida na 99play em: {x.jogo99}</p>}
              <LinhaIA p={daIA(x)} chanceApp={x.chance} melhor={melhorIA(x)} />
            </div>
            <span className="flex items-center gap-2">
              <span className="flex flex-col items-end"><Prob prob={Math.round(x.chance)} /><span className="text-[11px] text-muted-foreground">precisa de {Math.round(100 / x.odd)}%</span></span>
              <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${temValor(x.ev) ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>{x.ev > 0 ? `EV +${x.ev}%` : "sem valor"}</span>
              {x.evento99 && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a>}
              <BotaoCupom sel={{ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }} />
            </span>
          </li>)}</ul>}
        <p className="mt-2 text-xs text-muted-foreground">Odd perto de 2 = chance perto de 50%: vai errar quase tanto quanto acertar. "Precisa de X%" é o acerto mínimo para empatar com essa odd; só vale quando a chance do app passa disso. Atualiza a cada 5 minutos.</p>
      </>}
  </section>;
}

type ItemIA = RespostaIAOddsAltas["itens"][number];

/** Botão e resumo do palpite da IA (só nesta seção), para comparar com o palpite do app. */
function CaixaIA({ pedir, carregando, erro, resp }: { pedir: () => void; carregando: boolean; erro: string | null; resp: (RespostaIAOddsAltas & { reutilizado: boolean }) | null }) {
  return <div className="mt-3 rounded-lg border border-accent/50 bg-accent/5 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-foreground">🤖 Palpite da IA</h3>
      <Button size="sm" variant="outline" disabled={carregando} onClick={pedir}>{carregando ? "A IA está analisando…" : resp ? "Pedir de novo" : "Ver palpite da IA"}</Button>
    </div>
    {!resp && !erro && !carregando && <p className="mt-1 text-xs text-muted-foreground">A IA olha os mesmos palpites e o pré-jogo (5 pontos, escanteios no campeonato, confronto direto) e diz se apostaria ou passaria, com a chance dela. Assim você compara o app com a IA.</p>}
    {erro && <p className="mt-1 text-xs text-destructive">{erro}</p>}
    {resp && <>
      {resp.resumo && <p className="mt-1 text-sm text-foreground">{resp.resumo}</p>}
      <p className="mt-1 text-xs text-muted-foreground">{resp.itens.filter((i) => i.veredito === "aposto").length} de {resp.itens.length} a IA apostaria · ⭐ = as 2 que ela mais compraria · gerado às {hora(resp.geradoEm)}{resp.reutilizado ? " (guardado)" : ""}</p>
    </>}
  </div>;
}

/** Opinião da IA numa linha, comparada com a chance do app. */
function LinhaIA({ p, chanceApp, melhor }: { p: ItemIA | undefined; chanceApp: number; melhor: boolean }) {
  if (!p) return null;
  const concorda = (p.veredito === "aposto") === (chanceApp >= 50);
  return <p className={`mt-0.5 w-full text-[11px] ${p.veredito === "aposto" ? "text-primary" : "text-muted-foreground"}`}>
    {melhor ? "⭐ " : ""}<strong>IA: {p.veredito === "aposto" ? "aposta" : "passa"} · {p.chance}%</strong> (app {Math.round(chanceApp)}%){concorda ? " · app e IA concordam" : " · app e IA discordam"} — {p.motivo}
  </p>;
}

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** 2 múltiplas da IA para cobrir a múltipla de 3 do app (pernas do mesmo jogo que ganham quando a perna do app perde). */
function Coberturas({ pedir, carregando, erro, resp, levar }: { pedir: () => void; carregando: boolean; erro: string | null;
  resp: { principal: { pernas: string[]; odd: number; chance: number }; coberturas: CoberturaIA[]; geradoEm: string; reutilizado: boolean } | null; levar: (c: CoberturaIA) => void }) {
  const descobertas = resp ? resp.principal.pernas.filter((p) => !resp.coberturas.some((c) => c.cobre.includes(p))) : [];
  return <div className="mt-3 rounded-lg border border-accent/50 bg-card p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="text-sm font-semibold text-foreground">🤖 2 múltiplas da IA para cobrir</h4>
      <Button size="sm" variant="outline" disabled={carregando} onClick={pedir}>{carregando ? "A IA está montando…" : resp ? "Montar de novo" : "Montar coberturas"}</Button>
    </div>
    {!resp && !erro && !carregando && <p className="mt-1 text-xs text-muted-foreground">A IA monta 2 múltiplas com pernas do mesmo jogo que ganham quando uma perna da múltipla acima perde (ex.: "Menos de 9,5" cobre "Mais de 9,5"; "Vitória do visitante" cobre "mandante ou empate").</p>}
    {erro && <p className="mt-1 text-xs text-destructive">{erro}</p>}
    {resp && <div className="mt-2 space-y-3">
      {resp.coberturas.map((c, i) => <div key={i} className="rounded-md border border-border p-2">
        <p className="text-sm font-semibold text-foreground">Cobertura {i + 1} · odd <span className="text-primary">{odd(c.odd)}</span> · chance <Prob prob={c.chance} /></p>
        <ul className="mt-1 space-y-0.5">{c.pernas.map((x) => <li key={`${x.fixture}-${x.mercado}`} className="text-xs text-foreground">
          <strong>{x.mercado}</strong> · odd {odd(x.odd)} · {Math.round(x.chance)}% <span className="text-muted-foreground">· {x.jogo}</span>
          {x.cobre.length > 0 && <span className="block text-[11px] text-primary">↩ cobre: {x.cobre.join("; ")}</span>}
        </li>)}</ul>
        {c.motivo && <p className="mt-1 text-[11px] text-muted-foreground">{c.motivo}</p>}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">R$ 10 aqui voltam {reais(10 * c.odd)} se bater</span>
          <Button size="sm" variant="outline" onClick={() => levar(c)}>Levar para o cupom</Button>
        </div>
      </div>)}
      <p className="text-[11px] text-muted-foreground">
        Principal: R$ 10 voltam {reais(10 * resp.principal.odd)}. Se a principal cair por uma perna coberta, a cobertura dessa perna ainda pode bater (se as outras pernas dela também baterem).
        {descobertas.length > 0 ? ` Sem cobertura hoje: ${descobertas.join("; ")}.` : " As 3 pernas da principal têm cobertura."}
        {" "}Cobrir diminui o tamanho da perda, mas cada aposta a mais paga a margem da casa: no total, o retorno esperado cai um pouco. Gerado às {hora(resp.geradoEm)}{resp.reutilizado ? " (guardado)" : ""}.
      </p>
    </div>}
  </div>;
}
