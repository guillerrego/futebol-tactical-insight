import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { chavePalpiteNBA, conferirPalpiteNBA, umaVariacaoPorJogo, type PalpiteNBA, type PalpiteNBAConferido } from "./nba-palpites";

const palpite = z.object({ id: z.string().max(20), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.string().max(40), eventoId: z.number().int(), jogo: z.string().max(120), resultado: z.string().regex(/^(Mais|Menos) de /).max(60), linha: z.number(), prob: z.number().min(70).max(100), odd: z.number().positive(), tipo: z.enum(["principal", "variacao"]).optional() });

/** Guarda cada palpite uma única vez, só antes do início do jogo. */
export const registrarPalpitesNBA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ palpites: z.array(palpite).max(100) }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { validarPalpitesNBA } = await import("./seguranca-esportes.server");
    const novos = (await validarPalpitesNBA(data.palpites)).map((p) => ({ chave: chavePalpiteNBA({ ...p, ...(p.tipo ? { tipo: p.tipo } : {}) } as PalpiteNBA), resposta: p as unknown as Json, atualizado_em: new Date().toISOString() }));
    if (novos.length) {
      const { error } = await supabaseAdmin.from("analises_futebol_cache").upsert(novos, { onConflict: "chave", ignoreDuplicates: true });
      if (error) throw new Error("Não foi possível guardar os palpites da NBA.");
    }
    return { gravados: novos.length };
  });

/** Histórico público dos palpites, conferido com o placar final da ESPN. */
export const historicoPalpitesNBA = createServerFn({ method: "GET" }).handler(() => carregarHistoricoPalpitesNBA());

/** Histórico dos totais da NBA conferido (também usado pela calibração no servidor). */
export async function carregarHistoricoPalpitesNBA(): Promise<PalpiteNBAConferido[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { totaisFinaisNBA } = await import("./nba.server");
  const lista: PalpiteNBA[] = [];
  for (let inicio = 0; ; inicio += 500) {
    const { data, error } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "nba-palpite:%").order("chave").range(inicio, inicio + 499);
    if (error) throw new Error("Não foi possível carregar o histórico da NBA.");
    lista.push(...(data ?? []).map((r) => r.resposta as unknown as PalpiteNBA));
    if (!data || data.length < 500) break;
  }
  // Data do placar da ESPN (horário dos EUA) e a de Brasília: jogos depois da meia-noite ficavam sem conferir.
  const { datasPlacarNBA } = await import("./nba-historico");
  const { dataResultadoNBA } = await import("./seguranca-esportes");
  const datas = [...new Set(lista.filter((p) => Date.parse(p.hora) < Date.now()).flatMap((p) => Number.isFinite(Date.parse(p.hora)) ? datasPlacarNBA(p.hora) : []))].filter((d) => dataResultadoNBA(d));
  const totais: Record<string, number> = {};
  for (const d of datas) Object.assign(totais, await totaisFinaisNBA(d).catch(() => ({})));
  return umaVariacaoPorJogo(lista).map((p) => {
    const total = totais[p.id];
    return total === undefined ? p : conferirPalpiteNBA(p, total);
  }).sort((a, b) => b.hora.localeCompare(a.hora));
}
