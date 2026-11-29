import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { acertouTotalNBA, type PalpiteNBA, type PalpiteNBAConferido } from "./nba-palpites";

const palpite = z.object({ id: z.string().max(20), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.string().max(40), eventoId: z.number().int(), jogo: z.string().max(120), resultado: z.string().max(60), linha: z.number(), prob: z.number().min(0).max(100), odd: z.number().positive() });

/** Guarda cada palpite uma única vez, só antes do início do jogo. */
export const registrarPalpitesNBA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ palpites: z.array(palpite).max(30) }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const novos = data.palpites.filter((p) => Date.parse(p.hora) > Date.now()).map((p) => ({ chave: `nba-palpite:${p.id}`, resposta: p as unknown as Json, atualizado_em: new Date().toISOString() }));
    if (novos.length) await supabaseAdmin.from("analises_futebol_cache").upsert(novos, { onConflict: "chave", ignoreDuplicates: true });
    return { gravados: novos.length };
  });

/** Histórico público dos palpites, conferido com o placar final da ESPN. */
export const historicoPalpitesNBA = createServerFn({ method: "GET" }).handler(async (): Promise<PalpiteNBAConferido[]> => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { totaisFinaisNBA } = await import("./nba.server");
  const { data } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "nba-palpite:%").limit(5000);
  const lista = (data ?? []).map((r) => r.resposta as unknown as PalpiteNBA);
  const datas = [...new Set(lista.filter((p) => Date.parse(p.hora) < Date.now()).map((p) => p.data))];
  const totais: Record<string, number> = {};
  for (const d of datas) Object.assign(totais, await totaisFinaisNBA(d).catch(() => ({})));
  return lista.map((p) => {
    const total = totais[p.id];
    return total === undefined ? p : { ...p, total, ok: acertouTotalNBA(p, total) };
  }).sort((a, b) => b.hora.localeCompare(a.hora));
});
