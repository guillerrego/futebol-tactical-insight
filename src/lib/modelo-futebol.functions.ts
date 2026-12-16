import { createServerFn } from "@tanstack/react-start";
import type { Json } from "@/integrations/supabase/types";

/** Comparação do 1x2 (conta que aprende × fonte) nos jogos terminados; cache de 10 min (`fut-1x2-comparacao-v1`). */
export async function carregarComparacao1x2() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { compararResultados } = await import("./modelo-futebol");
  const CHAVE = "fut-1x2-comparacao-v1";
  const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", CHAVE).maybeSingle();
  if (c && Date.now() - Date.parse(c.atualizado_em) < 10 * 60_000) return c.resposta as unknown as ReturnType<typeof compararResultados>;
  const jogos: import("./modelo-futebol").JogoComparado[] = [];
  for (let pagina = 0; pagina < 20; pagina++) {
    const { data, error } = await supabaseAdmin.from("previsoes").select("data, casa, fora, payload").not("payload->resultadoModelo", "is", null)
      .order("data", { ascending: false }).range(pagina * 1000, pagina * 1000 + 999);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) {
      const p = r.payload as { placar?: string | null; percent?: { casa: number; empate: number; fora: number }; percentFonte?: { casa: number; empate: number; fora: number } } | null;
      if (p?.placar && p.percent && p.percentFonte) jogos.push({ jogo: `${r.casa} × ${r.fora}`, data: String(r.data), placar: p.placar, modelo: p.percent, fonte: p.percentFonte });
    }
    if (!data || data.length < 1000) break;
  }
  const out = compararResultados(jogos);
  await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: CHAVE, resposta: out as unknown as Json, atualizado_em: new Date().toISOString() });
  return out;
}

export const comparacao1x2Futebol = createServerFn({ method: "GET" }).handler(() => carregarComparacao1x2());
