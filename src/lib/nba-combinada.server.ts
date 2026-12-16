import type { Json } from "@/integrations/supabase/types";
import { emLotes } from "./fonte-futebol";
import { totaisFinaisNBA } from "./nba.server";
import { dadosJogoNBA, placarNBA, boxscoresNBA } from "./nba-jogadores.server";
import { mesmoTime } from "./odds-99play";
import { mercadosJogadoresNBA } from "./nba-jogadores";
import { carregarTotaisNBA99 } from "./odds-99play-nba.functions";
import {
  conferirCombinadaNBA, melhorParNBA, montarCombinadaNBA, LIMITE_JOGADOR_COMBINADA_NBA, MAX_ABAIXO_NBA,
  type LinhaPontosNBA, type MultiplaCombinadaConferida, type MultiplaCombinadaNBA, type ParCombinadoNBA,
} from "./nba-combinada";

const CHAVE = (data: string) => `nba-combinada:${data}`;

/**
 * Múltipla combinada do dia: em cada jogo ainda por começar, o melhor par jogador + pontos do time dele
 * ou total (linhas e odds da 99play); junta 2 ou 3 jogos. A primeira montada no dia fica guardada.
 */
export async function combinadaDoDia(data: string, somenteGuardada: boolean): Promise<{ multipla: MultiplaCombinadaNBA } | { erro: string } | { nenhuma: true }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const lerSalva = async () => (await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", CHAVE(data)).maybeSingle()).data?.resposta as unknown as MultiplaCombinadaNBA | undefined;
  const salva = await lerSalva();
  // Pontos pela calculadora e só os melhores jogadores (pedido do usuário em 12/12/2026): a de hoje montada do jeito
  // antigo é refeita enquanto nenhum jogo dela começou.
  const refazer = !!salva && (salva.fonte !== "calculadora" || !salva.velvet) && salva.pares.every((p) => Date.parse(p.hora) > Date.now());
  if (salva && (!refazer || somenteGuardada)) return { multipla: salva };
  if (somenteGuardada) return { nenhuma: true };

  const jogos = (await placarNBA(data).catch(() => [])).filter((j) => !j.iniciado && Date.parse(j.hora) > Date.now() && j.casaId && j.foraId);
  if (!jogos.length) return { erro: "Nenhum jogo desta data ainda por começar." };
  const linhas99 = await carregarTotaisNBA99();
  if ("erro" in linhas99) return { erro: "Não foi possível ler as linhas da 99play agora." };
  const { pontuacaoTimesNBA } = await import("./nba.server");
  const { projecaoJogoNBA, chanceMaisNBA } = await import("./nba-pontuacao");
  const { desfalquesCalcNBA } = await import("./nba-jogadores.server");
  const timesCalc = await pontuacaoTimesNBA().catch(() => []);

  const pares = (await emLotes(jogos, 2, async (j): Promise<ParCombinadoNBA | null> => {
    const t = linhas99.totais.find((o) => (mesmoTime(o.casa, j.casa) && mesmoTime(o.fora, j.fora)) || (mesmoTime(o.casa, j.fora) && mesmoTime(o.fora, j.casa)));
    if (!t) return null;
    const { r, d } = await dadosJogoNBA(j);
    if ("erro" in r || !d) return null;
    // Calculadora do jogo (ritmo, ataque × defesa, desfalques) para a chance da perna de pontos.
    const tc = timesCalc.find((x) => x.id === j.casaId), tf = timesCalc.find((x) => x.id === j.foraId);
    const des = await Promise.race([desfalquesCalcNBA(j.casaId, j.foraId, j.hora), new Promise<null>((ok) => setTimeout(() => ok(null), 20_000))]).catch(() => null);
    const proj0 = tc && tf ? projecaoJogoNBA(tc, tf, timesCalc, undefined, undefined, undefined, des ? { casa: des.casa.perda, fora: des.fora.perda } : undefined) : null;
    // Corrigida pela conta que aprende com as temporadas (16/12/2026).
    const proj = proj0 ? await (await import("./nba-calculadora.functions")).projecaoNBACorrigida(proj0, j.casaId, j.foraId, j.hora).catch(() => proj0) : null;
    const chanceCalc = proj ? (pontos: LinhaPontosNBA, timeId: string) => {
      const [esperado, desvio] = pontos.tipo === "total" ? [proj.total, proj.desvio] : timeId === j.casaId ? [proj.casa.pontos, proj.casa.desvio] : timeId === j.foraId ? [proj.fora.pontos, proj.fora.desvio] : [NaN, NaN];
      if (!Number.isFinite(esperado)) return null;
      const mais = chanceMaisNBA(esperado, desvio, pontos.linha);
      return pontos.lado === "mais" ? mais : Math.round((100 - mais) * 10) / 10;
    } : undefined;
    // As linhas principais da 99play ficam perto de 50%; para a perna de pontos chegar a 70%, valem também
    // as alternativas: "mais de" até 15 pontos abaixo da principal e "menos de" até 15 acima (sem linha inteira).
    // A chance conjunta medida nos jogos reais decide se o par com "menos de" vale a pena.
    const linhas = (principal: number, mais: number, menos: number, vs: { linha: number; mais: number; menos: number }[] | undefined) => {
      const alt = (vs ?? []).filter((v) => !Number.isInteger(v.linha) && Math.abs(v.linha - principal) <= MAX_ABAIXO_NBA);
      return [
        { lado: "mais" as const, linha: principal, odd: mais }, ...alt.filter((v) => v.linha < principal).map((v) => ({ lado: "mais" as const, linha: v.linha, odd: v.mais })),
        { lado: "menos" as const, linha: principal, odd: menos }, ...alt.filter((v) => v.linha > principal).map((v) => ({ lado: "menos" as const, linha: v.linha, odd: v.menos })),
      ];
    };
    const porTime: Record<string, LinhaPontosNBA[]> = {};
    for (const lt of t.times ?? []) {
      const id = mesmoTime(lt.nome, j.casa) ? j.casaId : mesmoTime(lt.nome, j.fora) ? j.foraId : null;
      if (id) porTime[id] = linhas(lt.linha, lt.mais, lt.menos, lt.variacoes).map((x) => ({ tipo: "time" as const, ...x }));
    }
    const totais: LinhaPontosNBA[] = linhas(t.linha, t.mais, t.menos, t.variacoes).map((x) => ({ tipo: "total" as const, ...x }));
    // Só os melhores jogadores (pedido do usuário): os 6 de maior chance com 80%+, sem dúvida, um mercado cada
    // (o de maior chance). Sem nenhum de 80%, os de 70%+.
    const base = r.mercados.length ? r.mercados : mercadosJogadoresNBA(d.jogadores, d.desfalques, d.ultimos, d.contexto, LIMITE_JOGADOR_COMBINADA_NBA, d.posicoes ?? {});
    const porJogador = new Map<string, (typeof base)[number]>();
    for (const m of base.filter((x) => !x.duvida).sort((a, b) => b.prob - a.prob || b.linha - a.linha)) if (!porJogador.has(m.jogadorId)) porJogador.set(m.jogadorId, m);
    const mercados = [...porJogador.values()].slice(0, 6);
    const candidatos = mercados.flatMap((m) => {
      const jog = d.jogadores.find((x) => x.id === m.jogadorId);
      if (!jog) return [];
      const ult = d.ultimos[jog.timeId] ?? [];
      const rec = jog.jogos.filter((l) => ult.includes(l.jogo));
      if (!rec.length) return [];
      return [{ m, j: jog, minRecentes: rec.reduce((s, l) => s + l.min, 0) / rec.length, ctx: d.contexto[jog.timeId] }];
    });
    return melhorParNBA({ id: j.eventoId, hora: j.hora, casa: j.casa, fora: j.fora }, candidatos, porTime, totais, d.box, chanceCalc);
  })).filter((p): p is ParCombinadoNBA => p !== null);

  // Perna de jogador com a odd real da Velvet quando ela tem a linha (16/12/2026, pedido do usuário).
  const { oddsJogadoresVelvet } = await import("./odds-velvet.functions");
  const velvet = await oddsJogadoresVelvet(pares.flatMap((p) => p.pernas.filter((x) => x.tipo === "jogador").map((x) => ({ jogo: p.jogo, hora: p.hora, mercado: x.nome }))));
  for (const p of pares) {
    for (const x of p.pernas) if (x.tipo === "jogador") { const o = velvet.get(`${p.jogo}|${x.nome}`); if (o) { x.odd = o; x.oddEstimada = false; x.oddVelvet = true; } }
    p.odd = Math.round(p.pernas.reduce((o, x) => o * x.odd, 1) * 100) / 100;
  }
  const multipla = { ...montarCombinadaNBA(pares, data), velvet: true };
  if (multipla.pares.length < 2) return { erro: "Não há pares jogador + pontos com chance suficiente em 2 jogos ou mais nesta data." };
  const { error } = await supabaseAdmin.from("analises_futebol_cache").upsert(
    { chave: CHAVE(data), resposta: multipla as unknown as Json, atualizado_em: new Date().toISOString() },
    { onConflict: "chave", ignoreDuplicates: !refazer },
  );
  if (error) console.error("Múltipla combinada NBA", error.message);
  return { multipla: (await lerSalva()) ?? multipla };
}

/** Histórico público das múltiplas combinadas, conferidas com os boxscores finais. */
export async function historicoCombinadasNBA(): Promise<MultiplaCombinadaConferida[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "nba-combinada:%").order("chave", { ascending: false }).limit(400);
  if (error) throw new Error("Não foi possível carregar as múltiplas combinadas.");
  const lista = (data ?? []).map((r) => r.resposta as unknown as MultiplaCombinadaNBA);
  const passados = lista.flatMap((m) => m.pares).filter((p) => Date.parse(p.hora) < Date.now());
  const datas = [...new Set(passados.flatMap((p) => [5, 3].map((h) => new Date(Date.parse(p.hora) - h * 3600_000).toISOString().slice(0, 10))))];
  const encerrados = new Set<string>();
  for (const d of datas) for (const id of Object.keys(await totaisFinaisNBA(d).catch(() => ({})))) encerrados.add(id);
  const jogos = [...new Map(passados.filter((p) => encerrados.has(p.eventoId)).map((p) => [p.eventoId, { id: p.eventoId, hora: p.hora }])).values()];
  const box = new Map((await boxscoresNBA(jogos)).map((b) => [b.id, b]));
  return lista.map((m) => conferirCombinadaNBA(m, box));
}
