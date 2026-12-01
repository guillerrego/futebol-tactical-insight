import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Múltipla combinada do dia (jogador + pontos do time/total). Usa as linhas da 99play, por isso exige login. */
export const combinadaNBA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), somenteGuardada: z.boolean().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { combinadaDoDia } = await import("./nba-combinada.server");
    return combinadaDoDia(data.data, data.somenteGuardada === true);
  });

/** Histórico público das múltiplas combinadas. */
export const historicoCombinadasNBA = createServerFn({ method: "GET" }).handler(async () => {
  const { historicoCombinadasNBA: ler } = await import("./nba-combinada.server");
  return ler();
});
