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
