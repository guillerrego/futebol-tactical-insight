import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { apostaSchema, statusAposta, UNIDADE_CENTAVOS } from "./apostas";

export const listarApostas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("apostas").select("*").eq("user_id", context.userId).order("criado_em", { ascending: false });
    if (error) throw new Error("Não foi possível carregar suas apostas.");
    return data ?? [];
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