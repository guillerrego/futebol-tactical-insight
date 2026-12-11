import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type { PalpiteCalculadoraConferido, PalpiteCalculadoraNBA } from "./nba-pontuacao";

/**
 * "Acerto da calculadora" (pedido do usuário): para cada jogo da NBA da data que ainda não começou, calcula o total
 * esperado pela calculadora (ritmo + eficiência) e o lado indicado na linha principal da 99play, e guarda uma vez
 * antes do jogo (`nba-calc:{espnId}`, o primeiro vale). Devolve os palpites do dia para a aba Pontuação.
 */
export const calculadoraDoDiaNBA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .handler(async ({ data }): Promise<{ palpites: PalpiteCalculadoraNBA[] }> => {
    const [{ carregarNBA, pontuacaoTimesNBA }, { carregarTotaisNBA99 }, { projecaoJogoNBA, palpiteCalculadora }, { mesmoTime }, { supabaseAdmin }] = await Promise.all([
      import("./nba.server"), import("./odds-99play-nba.functions"), import("./nba-pontuacao"), import("./odds-99play"), import("@/integrations/supabase/client.server"),
    ]);
    const jogos = (await carregarNBA(data.data)).filter((j) => !j.encerrado && Date.parse(j.hora) > Date.now());
    if (!jogos.length) return { palpites: [] };
    const [times, t] = await Promise.all([pontuacaoTimesNBA(), carregarTotaisNBA99().catch(() => null)]);
    const totais = t && "totais" in t ? t.totais : [];
    const palpites: PalpiteCalculadoraNBA[] = [];
    for (const j of jogos) {
      const casa = times.find((x) => x.id === j.casa.id), fora = times.find((x) => x.id === j.fora.id);
      if (!casa || !fora) continue;
      const proj = projecaoJogoNBA(casa, fora, times);
      if (!proj) continue;
      const tt = totais.find((o) => (mesmoTime(o.casa, j.casa.nome) && mesmoTime(o.fora, j.fora.nome)) || (mesmoTime(o.casa, j.fora.nome) && mesmoTime(o.fora, j.casa.nome)));
      palpites.push(palpiteCalculadora({ id: j.id, data: data.data, hora: j.hora, jogo: `${j.fora.nome} @ ${j.casa.nome}`, esperado: proj.total, desvio: proj.desvio },
        tt ? { linha: tt.linha, mais: tt.mais, menos: tt.menos } : undefined, tt?.variacoes ?? []));
    }
    // Guarda cada jogo uma vez, antes do início (o primeiro vale; sem linha da casa ainda, pode ganhar a linha depois).
    for (const p of palpites) {
      const chave = `nba-calc:${p.id}`;
      const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", chave).maybeSingle();
      const antes = c?.resposta as unknown as PalpiteCalculadoraNBA | null;
      if (antes && (antes.linha !== undefined || p.linha === undefined)) continue;
      await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: p as unknown as Json, atualizado_em: new Date().toISOString() });
    }
    return { palpites };
  });

/** Histórico da calculadora conferido com o total final da ESPN (datas dos EUA e de Brasília). */
export const historicoCalculadoraNBA = createServerFn({ method: "GET" }).handler(async (): Promise<PalpiteCalculadoraConferido[]> => carregarHistoricoCalculadora());

export async function carregarHistoricoCalculadora(): Promise<PalpiteCalculadoraConferido[]> {
  const [{ supabaseAdmin }, { totaisFinaisNBA }, { datasPlacarNBA }, { conferirCalculadora }] = await Promise.all([
    import("@/integrations/supabase/client.server"), import("./nba.server"), import("./nba-historico"), import("./nba-pontuacao"),
  ]);
  await reconstruirCalculadoraNBA().catch((e) => console.error("Reconstruir calculadora", e));
  const lista: PalpiteCalculadoraNBA[] = [];
  for (let inicio = 0; inicio < 50_000; inicio += 1000) {
    const { data, error } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "nba-calc:%").order("chave").range(inicio, inicio + 999);
    if (error) throw new Error("Não foi possível carregar o histórico da calculadora.");
    lista.push(...(data ?? []).map((r) => r.resposta as unknown as PalpiteCalculadoraNBA));
    if (!data || data.length < 1000) break;
  }
  const datas = [...new Set(lista.filter((p) => Date.parse(p.hora) < Date.now()).flatMap((p) => [p.data, ...datasPlacarNBA(p.hora)]))];
  const totais: Record<string, number> = {};
  for (const d of datas) Object.assign(totais, await totaisFinaisNBA(d).catch(() => ({})));
  return lista.map((p) => (totais[p.id] === undefined ? p : conferirCalculadora(p, totais[p.id]!))).sort((a, b) => b.hora.localeCompare(a.hora));
}

/**
 * Puxa para as estatísticas os jogos dos 2 dias anteriores que ficaram sem palpite guardado (pedido do usuário):
 * refaz a calculadora com os placares de ANTES do jogo (mínimo, máximo, sofridos e variação) e a última linha da
 * 99play lida antes do início (`fecha99-nba:{espnId}`, a mesma do CLV). O ritmo e a eficiência vêm das médias da
 * temporada da ESPN, que já incluem esse jogo — por isso esses palpites ficam marcados `reconstruido`. Cada data
 * é refeita uma vez (`nba-calc-reconstruido:{data}`).
 */
async function reconstruirCalculadoraNBA() {
  const [{ supabaseAdmin }, { carregarNBA, pontuacaoTimesNBA }, { projecaoJogoNBA, palpiteCalculadora }] = await Promise.all([
    import("@/integrations/supabase/client.server"), import("./nba.server"), import("./nba-pontuacao"),
  ]);
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const dias = [1, 2].map((n) => new Date(Date.parse(`${hoje}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10));
  for (const dia of dias) {
    const marca = `nba-calc-reconstruido:${dia}`;
    const { data: feito } = await supabaseAdmin.from("analises_futebol_cache").select("chave").eq("chave", marca).maybeSingle();
    if (feito) continue;
    const jogos = (await carregarNBA(dia)).filter((j) => j.encerrado && j.casa.id && j.fora.id);
    if (!jogos.length) continue;
    const chaves = jogos.map((j) => `nba-calc:${j.id}`);
    const { data: existentes } = await supabaseAdmin.from("analises_futebol_cache").select("chave").in("chave", chaves);
    const ja = new Set((existentes ?? []).map((r) => r.chave));
    const faltam = jogos.filter((j) => !ja.has(`nba-calc:${j.id}`));
    if (faltam.length) {
      const inicio = faltam.map((j) => j.hora).sort()[0]!;
      const times = await pontuacaoTimesNBA(inicio);
      const { data: linhas } = await supabaseAdmin.from("analises_futebol_cache").select("chave, resposta").in("chave", faltam.map((j) => `fecha99-nba:${j.id}`));
      const linhaDe = new Map((linhas ?? []).map((r) => [r.chave.slice(12), (r.resposta as unknown as { total?: import("./odds-99play-nba").TotalNBA99 } | null)?.total]));
      for (const j of faltam) {
        const casa = times.find((x) => x.id === j.casa.id), fora = times.find((x) => x.id === j.fora.id);
        const proj = casa && fora ? projecaoJogoNBA(casa, fora, times) : null;
        if (!proj) continue;
        const t = linhaDe.get(j.id);
        const p = palpiteCalculadora({ id: j.id, data: dia, hora: j.hora, jogo: `${j.fora.nome} @ ${j.casa.nome}`, esperado: proj.total, desvio: proj.desvio },
          t ? { linha: t.linha, mais: t.mais, menos: t.menos } : undefined, t?.variacoes ?? []);
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: `nba-calc:${j.id}`, resposta: { ...p, reconstruido: true } as unknown as Json, atualizado_em: new Date().toISOString() });
      }
    }
    await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: marca, resposta: { feito: true } as unknown as Json, atualizado_em: new Date().toISOString() });
  }
}
