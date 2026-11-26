import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const lerInicioEstatisticas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.auth.getUser();
    if (error || !data.user) throw new Error("Não foi possível carregar o período das estatísticas.");
    const inicio = z.iso.datetime().safeParse(data.user.user_metadata["estatisticas_inicio"]);
    return inicio.success ? inicio.data : null;
  });

export const reiniciarEstatisticas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ inicio: z.iso.datetime() }).parse(input))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.auth.updateUser({ data: { estatisticas_inicio: data.inicio } });
    if (error) throw new Error("Não foi possível reiniciar suas estatísticas.");
    return { inicio: data.inicio };
  });