import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Escanteios no campeonato (mín., máx. e média) dos dois times de um jogo de futebol; gasta a cota, por isso exige login. */
export const escanteiosDoJogo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ fixture: z.number().int().positive().max(100_000_000) }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { escanteiosNoCampeonato } = await import("./futebol-especiais.server");
    return escanteiosNoCampeonato(supabaseAdmin, data.fixture);
  });
