import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";

/** Guarda a primeira vez que cada oportunidade EV+ aparece antes do jogo, para as estatísticas dos palpites. */
export const registrarEV = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ itens: z.array(z.object({ id: z.number().int().positive(), resultado: z.string().max(120), prob: z.number().min(0).max(100), odd: z.number().min(1).max(1000), ev: z.number() })).max(300) }))
  .handler(async ({ data, context }) => {
    if (!data.itens.length) return { ok: true };
    const ids = [...new Set(data.itens.map((i) => i.id))];
    const { data: prev } = await context.supabase.from("previsoes").select("fixture_id, data, hora, payload").in("fixture_id", ids);
    const mapa = new Map((prev ?? []).map((p) => [p.fixture_id, p]));
    const linhas = data.itens.flatMap((i) => {
      const p = mapa.get(i.id);
      if (!p || !p.hora || new Date(p.hora).getTime() <= Date.now()) return [];
      const pl = p.payload as { casa?: string; fora?: string; liga?: string };
      return [{ chave: `ev-palpite:${i.id}:${i.resultado}`, resposta: { id: i.id, data: p.data, hora: p.hora, casa: pl.casa, fora: pl.fora, liga: pl.liga, nome: i.resultado, prob: i.prob, odd: i.odd, ev: i.ev } as unknown as Json }];
    });
    if (!linhas.length) return { ok: true };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("analises_futebol_cache").upsert(linhas, { onConflict: "chave", ignoreDuplicates: true });
    return { ok: true };
  });
