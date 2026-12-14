import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type { ConfigBanca } from "./banca";

/** Configuração do controle de banca de cada conta (cache `banca:{userId}`; só o próprio usuário lê e grava). */
export const lerBanca = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ConfigBanca | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", `banca:${context.userId}`).maybeSingle();
    return (data?.resposta as unknown as ConfigBanca | null) ?? null;
  });

export const salvarBanca = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ bancaCentavos: z.number().int().min(100).max(1_000_000_000), pct: z.number().min(0.5).max(10), limiteApostas: z.number().min(1).max(20), recomecar: z.boolean() }))
  .handler(async ({ data, context }): Promise<ConfigBanca> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const chave = `banca:${context.userId}`;
    const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", chave).maybeSingle();
    const antes = c?.resposta as unknown as ConfigBanca | null;
    // "Recomeçar" zera a conta: a banca informada vale a partir de agora.
    const config: ConfigBanca = { bancaCentavos: data.bancaCentavos, pct: data.pct, limiteApostas: data.limiteApostas, inicio: data.recomecar || !antes ? new Date().toISOString() : antes.inicio };
    await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: config as unknown as Json, atualizado_em: new Date().toISOString() });
    return config;
  });
