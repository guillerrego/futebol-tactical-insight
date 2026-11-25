import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const analisarPartida = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ fixtureId: z.number().int().positive() }))
  .handler(async ({ data, context }) => {
    const { executarAnalise } = await import("./analise-futebol.server");
    return executarAnalise(data.fixtureId, context.supabase);
  });