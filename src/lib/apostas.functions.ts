import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { liquidarMercado, liquidarMultipla, podeConferirResultado } from "./liquidacao";
import { multiplaSchema, probMultipla, apostaSchema, statusAposta, UNIDADE_CENTAVOS } from "./apostas";

export const listarApostas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("apostas").select("*").eq("user_id", context.userId).order("criado_em", { ascending: false });
    if (error) throw new Error("Não foi possível carregar suas apostas.");
    const apostas = data ?? [];
    try { await liquidarPendentes(context.supabase, apostas); } catch (e) { console.error("Liquidação automática falhou", e); }
    try {
      const { liquidarApostasNBA } = await import("./nba-liquidacao.server");
      await liquidarApostasNBA(context.supabase, apostas);
    } catch (e) { console.error("Liquidação automática da NBA falhou", e); }
    const ids = [...new Set(apostas.map((a) => a.fixture_id))];
    const { data: prev } = ids.length ? await context.supabase.from("previsoes").select("fixture_id, liga").in("fixture_id", ids) : { data: [] };
    const ligas = new Map((prev ?? []).map((p) => [Number(p.fixture_id), p.liga as string]));
    return apostas.map((a) => ({ ...a, liga: Array.isArray(a.pernas) ? null : ligas.get(Number(a.fixture_id)) ?? null }));
  });

export const salvarAposta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => apostaSchema.extend({ id: z.string().uuid().optional() }).parse(input))
  .handler(async ({ context, data }) => {
    const { id, ...valores } = data;
    const consulta = id
      ? context.supabase.from("apostas").update(valores).eq("id", id).eq("user_id", context.userId)
      : context.supabase.from("apostas").insert({ ...valores, user_id: context.userId, unidade_centavos: UNIDADE_CENTAVOS });
    const { data: aposta, error } = await consulta.select("*").single();
    if (error) throw new Error("Não foi possível salvar a aposta.");
    return aposta;
  });

export const salvarMultipla = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => multiplaSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { pernas, unidades, odd } = data;
    const primeira = pernas[0];
    if (!primeira) throw new Error("Selecione os mercados da múltipla.");
    const { data: aposta, error } = await context.supabase.from("apostas").insert({
      user_id: context.userId, unidade_centavos: UNIDADE_CENTAVOS, unidades, odd, status: "pendente",
      fixture_id: primeira.fixture_id, jogo: `Múltipla · ${pernas.length} seleções`,
      mercado: pernas.map((p) => `${p.jogo}: ${p.mercado}`).join(" + ").slice(0, 300), probabilidade: probMultipla(pernas), pernas,
    }).select("*").single();
    if (error) throw new Error("Não foi possível salvar a múltipla.");
    return aposta;
  });

export const alterarResultado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), status: statusAposta }).parse(input))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("apostas").update({ status: data.status }).eq("id", data.id).eq("user_id", context.userId).select("id").single();
    if (error) throw new Error("Não foi possível alterar o resultado.");
    return { ok: true };
  });

export const excluirAposta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("apostas").delete().eq("id", data.id).eq("user_id", context.userId).select("id").single();
    if (error) throw new Error("Não foi possível excluir a aposta.");
    return { ok: true };
  });
/**
 * Apaga de vez as apostas do próprio usuário registradas até o fim de uma data (horário de Brasília), pedido do
 * usuário em 13/12/2026. A tela pede confirmação antes; não dá para desfazer.
 */
export const excluirApostasAte = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ ate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(input))
  .handler(async ({ context, data }) => {
    // Fim do dia em Brasília (UTC−3) = 03:00 UTC do dia seguinte.
    const limite = new Date(Date.parse(`${data.ate}T03:00:00Z`) + 86_400_000).toISOString();
    const { data: apagadas, error } = await context.supabase.from("apostas").delete().eq("user_id", context.userId).lt("criado_em", limite).select("id");
    if (error) throw new Error("Não foi possível apagar as apostas.");
    return { apagadas: apagadas?.length ?? 0 };
  });

/** Confere placares finais somente após duas horas do início de cada jogo. */
async function liquidarPendentes(supabase: any, apostas: any[]) {
  const pend = apostas.filter((a) => a.status === "pendente");
  if (!pend.length) return;
  const ids = [...new Set(pend.flatMap((a) => (Array.isArray(a.pernas) ? a.pernas : [a]).map((x: any) => Number(x.fixture_id))))];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { salvarResultados } = await import("./ultimos.server");
  const { data: prev } = await supabaseAdmin.from("previsoes").select("fixture_id, hora").in("fixture_id", ids);
  const agora = Date.now();
  const elegiveis = (prev ?? []).filter((p) => podeConferirResultado(p.hora, agora)).map((p) => Number(p.fixture_id));
  if (!elegiveis.length) return;
  const buscar = async () => new Map(((await supabaseAdmin.from("resultados").select("*").in("fixture_id", elegiveis)).data ?? []).map((r) => [Number(r.fixture_id), r]));
  let res = await buscar();
  const faltam = elegiveis.filter((id) => !res.has(id));
  const key = process.env["API_FOOTBALL_KEY"];
  if (key && faltam.length) {
    for (let i = 0; i < faltam.length; i += 20) {
      const r = await fetch(`https://v3.football.api-sports.io/fixtures?ids=${faltam.slice(i, i + 20).join("-")}`, { headers: { "x-apisports-key": key } }).then((x) => x.json()).catch(() => null);
      if (r?.response) await salvarResultados(supabaseAdmin, r.response, true);
    }
    res = await buscar();
  }
  for (const a of pend) {
    let st: "ganhou" | "perdeu" | null;
    if (Array.isArray(a.pernas)) st = liquidarMultipla(a.pernas, res as any);
    else { const f = res.get(Number(a.fixture_id)); st = f ? liquidarMercado(a.mercado, f.casa, f.fora, f.gols_casa, f.gols_fora) : null; }
    if (!st) continue;
    const { error } = await supabase.from("apostas").update({ status: st }).eq("id", a.id).eq("user_id", a.user_id);
    if (!error) a.status = st;
  }
}

/**
 * Odd de fechamento (CLV) das suas apostas simples: a última odd da 99play guardada antes do início do jogo
 * (futebol `fecha99:{fixture}`, NBA `fecha99-nba:{espnId}`). `final` = o jogo já começou (é mesmo o fechamento).
 */
export const fechamentoApostas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Record<string, { odd: number; final: boolean }>> => {
    const { data } = await context.supabase.from("apostas").select("id, fixture_id, mercado, pernas").eq("user_id", context.userId)
      .is("pernas", null).order("criado_em", { ascending: false }).limit(500);
    const simples = (data ?? []).filter((a) => a.fixture_id > 2);
    if (!simples.length) return {};
    const { esporteDoJogo } = await import("./esporte-aposta");
    const chave = (f: number) => (esporteDoJogo(f) === "nba" ? `fecha99-nba:${f}` : `fecha99:${f}`);
    const chaves = [...new Set(simples.map((a) => chave(a.fixture_id)))];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { chaveAcessoCLV } = await import("./seguranca-esportes");
    const { data: acessos } = await supabaseAdmin.from("analises_futebol_cache").select("chave").in("chave", chaves.map((c) => chaveAcessoCLV(context.userId, c)));
    const permitidas = new Set((acessos ?? []).map((a) => a.chave));
    const autorizadas = chaves.filter((c) => permitidas.has(chaveAcessoCLV(context.userId, c)));
    const snaps = new Map<string, unknown>();
    for (let i = 0; i < autorizadas.length; i += 100) {
      const { data: rows } = await supabaseAdmin.from("analises_futebol_cache").select("chave, resposta").in("chave", autorizadas.slice(i, i + 100));
      for (const r of rows ?? []) snaps.set(r.chave, r.resposta);
    }
    const { oddFechamentoFutebol, oddFechamentoNBA } = await import("./clv");
    type Fut = import("./clv").FechamentoFutebol; type Nba = import("./clv").FechamentoNBA;
    const out: Record<string, { odd: number; final: boolean }> = {};
    for (const a of simples) {
      const s = snaps.get(chave(a.fixture_id));
      if (!s) continue;
      const nba = esporteDoJogo(a.fixture_id) === "nba";
      const odd = nba ? oddFechamentoNBA(a.mercado, (s as Nba).total) : oddFechamentoFutebol(a.mercado, s as Fut);
      if (odd && odd > 1) out[a.id] = { odd, final: Date.parse((s as Fut | Nba).hora) <= Date.now() };
    }
    return out;
  });
