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
  if (salva) return { multipla: salva };
  if (somenteGuardada) return { nenhuma: true };

  const jogos = (await placarNBA(data).catch(() => [])).filter((j) => !j.iniciado && Date.parse(j.hora) > Date.now() && j.casaId && j.foraId);
  if (!jogos.length) return { erro: "Nenhum jogo desta data ainda por começar." };
  const linhas99 = await carregarTotaisNBA99();
  if ("erro" in linhas99) return { erro: "Não foi possível ler as linhas da 99play agora." };

  const pares = (await emLotes(jogos, 2, async (j): Promise<ParCombinadoNBA | null> => {
    const t = linhas99.totais.find((o) => (mesmoTime(o.casa, j.casa) && mesmoTime(o.fora, j.fora)) || (mesmoTime(o.casa, j.fora) && mesmoTime(o.fora, j.casa)));
    if (!t) return null;
    const { r, d } = await dadosJogoNBA(j);
    if ("erro" in r || !d) return null;
    // As linhas principais da 99play ficam perto de 50%; para a perna de pontos chegar a 70%,
    // vale "mais de" nas linhas alternativas abaixo da principal (até 15 pontos), sem linha inteira.
    const abaixo = (principal: number, odd: number, vs: { linha: number; mais: number }[] | undefined) =>
      [{ linha: principal, odd }, ...(vs ?? []).filter((v) => v.linha < principal && principal - v.linha <= MAX_ABAIXO_NBA && !Number.isInteger(v.linha)).map((v) => ({ linha: v.linha, odd: v.mais }))];
    const porTime: Record<string, LinhaPontosNBA[]> = {};
    for (const lt of t.times ?? []) {
      const id = mesmoTime(lt.nome, j.casa) ? j.casaId : mesmoTime(lt.nome, j.fora) ? j.foraId : null;
      if (id) porTime[id] = abaixo(lt.linha, lt.mais, lt.variacoes).map((x) => ({ tipo: "time" as const, ...x }));
    }
    const totais: LinhaPontosNBA[] = abaixo(t.linha, t.mais, t.variacoes).map((x) => ({ tipo: "total" as const, ...x }));
    // Jogadores a partir de 70%: a linha mais alta com 80%+ e também a mais alta com 70%+ (odd maior).
    const de70 = mercadosJogadoresNBA(d.jogadores, d.desfalques, d.ultimos, d.contexto, LIMITE_JOGADOR_COMBINADA_NBA);
    const mercados = [...new Map([...r.mercados, ...de70].map((m) => [`${m.jogadorId}:${m.estat}:${m.linha}`, m])).values()];
    const candidatos = mercados.flatMap((m) => {
      const jog = d.jogadores.find((x) => x.id === m.jogadorId);
      if (!jog) return [];
      const ult = d.ultimos[jog.timeId] ?? [];
      const rec = jog.jogos.filter((l) => ult.includes(l.jogo));
      if (!rec.length) return [];
      return [{ m, j: jog, minRecentes: rec.reduce((s, l) => s + l.min, 0) / rec.length, ctx: d.contexto[jog.timeId] }];
    });
    return melhorParNBA({ id: j.eventoId, hora: j.hora, casa: j.casa, fora: j.fora }, candidatos, porTime, totais, d.box);
  })).filter((p): p is ParCombinadoNBA => p !== null);

  const multipla = montarCombinadaNBA(pares, data);
  if (multipla.pares.length < 2) return { erro: "Não há pares jogador + pontos com chance suficiente em 2 jogos ou mais nesta data." };
  const { error } = await supabaseAdmin.from("analises_futebol_cache").upsert(
    { chave: CHAVE(data), resposta: multipla as unknown as Json, atualizado_em: new Date().toISOString() },
    { onConflict: "chave", ignoreDuplicates: true },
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
