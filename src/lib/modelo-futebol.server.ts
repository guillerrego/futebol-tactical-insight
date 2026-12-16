import type { Json } from "@/integrations/supabase/types";
import type { JogoFut, ModeloFutebol } from "./modelo-futebol";

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];
const CHAVE = "fut-modelo-resultado-v1";
const PRAZO = 12 * 3600_000;
let memoria: { expira: number; valor: Promise<{ modelo: ModeloFutebol | null; jogos: JogoFut[] }> } | null = null;

/**
 * Conta que aprende do futebol (16/12/2026): resultados guardados (todas as ligas) e o modelo treinado com eles.
 * Os resultados ficam 30 min em memória; os pesos, 12 h no banco (`fut-modelo-resultado-v1`).
 */
export function modeloFutebol(admin: Admin): Promise<{ modelo: ModeloFutebol | null; jogos: JogoFut[] }> {
  if (memoria && memoria.expira > Date.now()) return memoria.valor;
  const valor = (async () => {
    const jogos: JogoFut[] = [];
    for (let pagina = 0; pagina < 30; pagina++) {
      const { data, error } = await admin.from("resultados").select("fixture_id, data, liga, casa_id, fora_id, gols_casa, gols_fora")
        .order("data", { ascending: true }).order("fixture_id", { ascending: true }).range(pagina * 1000, pagina * 1000 + 999);
      if (error) throw new Error(error.message);
      for (const r of data ?? []) if (r.gols_casa !== null && r.gols_fora !== null) jogos.push({ fx: Number(r.fixture_id), data: String(r.data), liga: r.liga ?? "", c: r.casa_id, f: r.fora_id, gc: r.gols_casa, gf: r.gols_fora });
      if (!data || data.length < 1000) break;
    }
    const { data: c } = await admin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", CHAVE).maybeSingle();
    if (c && Date.now() - Date.parse(c.atualizado_em) < PRAZO) return { modelo: c.resposta as unknown as ModeloFutebol, jogos };
    const { treinarModeloFutebol } = await import("./modelo-futebol");
    const modelo = treinarModeloFutebol(jogos);
    if (modelo) await admin.from("analises_futebol_cache").upsert({ chave: CHAVE, resposta: modelo as unknown as Json, atualizado_em: new Date().toISOString() });
    return { modelo, jogos };
  })();
  memoria = { expira: Date.now() + 30 * 60_000, valor };
  valor.catch(() => { memoria = null; });
  return valor;
}
