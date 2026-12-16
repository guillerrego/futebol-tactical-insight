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
  .handler(({ data }) => calcularDoDiaNBA(data));

/** Calcula e guarda os palpites da calculadora de uma data (também chamado pela tarefa de hora em hora da NBA). */
export async function calcularDoDiaNBA(data: { data: string }): Promise<{ palpites: PalpiteCalculadoraNBA[] }> {
    const [{ carregarNBA, pontuacaoTimesNBA }, { carregarTotaisNBA99 }, { projecaoJogoNBA, projecaoRecenteNBA, projecaoCompletaNBA, palpiteCalculadora }, { mesmoTime }, { supabaseAdmin }] = await Promise.all([
      import("./nba.server"), import("./odds-99play-nba.functions"), import("./nba-pontuacao"), import("./odds-99play"), import("@/integrations/supabase/client.server"),
    ]);
    const jogos = (await carregarNBA(data.data)).filter((j) => !j.encerrado && Date.parse(j.hora) > Date.now());
    if (!jogos.length) return { palpites: [] };
    const [times, t] = await Promise.all([pontuacaoTimesNBA(), carregarTotaisNBA99().catch(() => null)]);
    const totais = t && "totais" in t ? t.totais : [];
    const palpites: PalpiteCalculadoraNBA[] = [];
    // Desfalques de cada jogo (em paralelo, até 25 s cada; sem resposta, conta sem desfalques).
    const { desfalquesCalcNBA } = await import("./nba-jogadores.server");
    const limite = <T,>(p: Promise<T>) => Promise.race([p, new Promise<null>((ok) => setTimeout(() => ok(null), 25_000))]).catch(() => null);
    const des = await Promise.all(jogos.map((j) => j.casa.id && j.fora.id ? limite(desfalquesCalcNBA(j.casa.id, j.fora.id, j.hora)) : Promise.resolve(null)));
    for (const [i, j] of jogos.entries()) {
      const casa = times.find((x) => x.id === j.casa.id), fora = times.find((x) => x.id === j.fora.id);
      if (!casa || !fora) continue;
      const d = des[i];
      const proj = projecaoJogoNBA(casa, fora, times, undefined, undefined, undefined, d ? { casa: d.casa.perda, fora: d.fora.perda } : undefined);
      if (!proj) continue;
      const tt = totais.find((o) => (mesmoTime(o.casa, j.casa.nome) && mesmoTime(o.fora, j.fora.nome)) || (mesmoTime(o.casa, j.fora.nome) && mesmoTime(o.fora, j.casa.nome)));
      // Teste A/B (15/12/2026): a mesma conta com a fase recente, guardada junto para comparar o erro depois.
      const rec = projecaoRecenteNBA(proj, casa, fora);
      // Versão completa (15/12/2026): casa/fora, cansaço, confronto direto e movimento da linha desde a primeira leitura.
      const { data: guardado } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", `nba-calc:${j.id}`).maybeSingle();
      const g = guardado?.resposta as unknown as PalpiteCalculadoraNBA | null;
      const abertura = g?.linhaAbertura ?? g?.linha ?? tt?.linha;
      const comp = projecaoCompletaNBA(proj, casa, fora, j.hora, { abertura, atual: tt?.linha });
      palpites.push(palpiteCalculadora({ id: j.id, data: data.data, hora: j.hora, jogo: `${j.fora.nome} @ ${j.casa.nome}`, esperado: proj.total, desvio: proj.desvio,
        pontosCasa: proj.pontosCasa, pontosFora: proj.pontosFora, ...(rec ? { recente: { esperado: rec.total, casa: rec.pontosCasa, fora: rec.pontosFora } } : {}),
        completa: { esperado: comp.total, casa: comp.pontosCasa, fora: comp.pontosFora, ajustes: comp.ajustes }, ...(abertura !== undefined ? { linhaAbertura: abertura } : {}),
        ...(d && (d.casa.perda || d.fora.perda) ? { desfalques: { casa: d.casa.perda, fora: d.fora.perda, nomes: [...d.casa.lista, ...d.fora.lista].map((x) => `${x.nome} (${x.status}, −${String(x.perda).replace(".", ",")})`) } } : {}) },
        tt ? { linha: tt.linha, mais: tt.mais, menos: tt.menos } : undefined, tt?.variacoes ?? []));
    }
    // Guarda cada jogo uma vez, antes do início (o primeiro vale; sem linha da casa ainda, pode ganhar a linha depois).
    for (const p of palpites) {
      const chave = `nba-calc:${p.id}`;
      const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", chave).maybeSingle();
      const antes = c?.resposta as unknown as PalpiteCalculadoraNBA | null;
      // Versão completa e linha de abertura: atualizadas a cada cálculo até o jogo começar, sem mudar o resto do que já valia.
      if (antes && p.completa) {
        const novo = { ...antes, completa: p.completa, ...(antes.linhaAbertura === undefined && p.linhaAbertura !== undefined ? { linhaAbertura: p.linhaAbertura } : {}),
          ...(!antes.recente && p.recente ? { pontosCasa: p.pontosCasa, pontosFora: p.pontosFora, recente: p.recente } : {}),
          ...(antes.linha === undefined && p.linha !== undefined ? { ...p, esperado: antes.esperado, desvio: antes.desvio, completa: p.completa } : {}) };
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: novo as unknown as Json, atualizado_em: new Date().toISOString() });
        continue;
      }
      // Guardado antes do teste A/B: ganha só as contas novas (pontos por time e fase recente), sem mudar o que já valia.
      if (antes && !antes.recente && p.recente) {
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, atualizado_em: new Date().toISOString(),
          resposta: { ...antes, pontosCasa: p.pontosCasa, pontosFora: p.pontosFora, recente: p.recente, ...(antes.linha === undefined && p.linha !== undefined ? { ...p, esperado: antes.esperado, desvio: antes.desvio } : {}) } as unknown as Json });
        continue;
      }
      if (antes && (antes.linha !== undefined || p.linha === undefined)) continue;
      await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: p as unknown as Json, atualizado_em: new Date().toISOString() });
    }
    return { palpites };
}

/** Desfalques dos dois times escolhidos na calculadora (jogo de hoje ou dos próximos 2 dias). */
export const desfalquesCalculadoraNBA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ casaId: z.string().regex(/^\d+$/), foraId: z.string().regex(/^\d+$/) }))
  .handler(async ({ data }) => {
    const { desfalquesCalcNBA } = await import("./nba-jogadores.server");
    return desfalquesCalcNBA(data.casaId, data.foraId, new Date().toISOString());
  });

/** Histórico da calculadora conferido com o total final da ESPN (datas dos EUA e de Brasília). */
export const historicoCalculadoraNBA = createServerFn({ method: "GET" }).handler(async (): Promise<PalpiteCalculadoraConferido[]> => carregarHistoricoCalculadora());

export async function carregarHistoricoCalculadora(): Promise<PalpiteCalculadoraConferido[]> {
  const [{ supabaseAdmin }, { totaisFinaisNBA, pontosFinaisNBA }, { datasPlacarNBA }, { conferirCalculadora }] = await Promise.all([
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
  const porTime: Record<string, { casa: number; fora: number }> = {};
  for (const d of datas) {
    Object.assign(totais, await totaisFinaisNBA(d).catch(() => ({})));
    Object.assign(porTime, await pontosFinaisNBA(d).catch(() => ({})));
  }
  return lista.map((p) => (totais[p.id] === undefined ? p : { ...conferirCalculadora(p, totais[p.id]!), ...(porTime[p.id] ? { pontosFinais: porTime[p.id] } : {}) })).sort((a, b) => b.hora.localeCompare(a.hora));
}
