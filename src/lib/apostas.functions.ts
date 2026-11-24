import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { liquidarMercado, liquidarMultipla } from "./liquidacao";
import { multiplaSchema, probMultipla, apostaSchema, statusAposta, UNIDADE_CENTAVOS } from "./apostas";

export const listarApostas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("apostas").select("*").eq("user_id", context.userId).order("criado_em", { ascending: false });
    if (error) throw new Error("Não foi possível carregar suas apostas.");
    const apostas = data ?? [];
    try { await liquidarPendentes(context.supabase, apostas); } catch (e) { console.error("Liquidação automática falhou", e); }
    return apostas;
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
    const { data: aposta, error } = await context.supabase.from("apostas").insert({
      user_id: context.userId, unidade_centavos: UNIDADE_CENTAVOS, unidades, odd, status: "pendente",
      fixture_id: pernas[0]!.fixture_id, jogo: `Múltipla · ${pernas.length} seleções`,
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
/** Marca ganhou/perdeu sozinho quando o placar final do jogo já existe. */
async function liquidarPendentes(supabase: any, apostas: any[]) {
  const pend = apostas.filter((a) => a.status === "pendente");
  if (!pend.length) return;
  const ids = [...new Set(pend.flatMap((a) => (Array.isArray(a.pernas) ? a.pernas : [a]).map((x: any) => Number(x.fixture_id))))];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { salvarResultados } = await import("./ultimos.server");
  const buscar = async () => new Map(((await supabaseAdmin.from("resultados").select("*").in("fixture_id", ids)).data ?? []).map((r) => [Number(r.fixture_id), r]));
  let res = await buscar();
  const { data: prev } = await supabaseAdmin.from("previsoes").select("fixture_id, hora").in("fixture_id", ids);
  const faltam = (prev ?? []).filter((p) => !res.has(Number(p.fixture_id)) && p.hora && new Date(p.hora).getTime() < Date.now() - 2 * 3600_000).map((p) => p.fixture_id);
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
