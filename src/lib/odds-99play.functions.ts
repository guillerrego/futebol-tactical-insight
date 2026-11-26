import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { lerOdds99, type Odd99 } from "./odds-99play";

const PRAZO_MS = 10 * 60 * 1000;

export const buscarOdds99 = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ odds: Odd99[]; lidoEm: string } | { erro: string }> => {
    // Cache interno protege os créditos de leitura; só é usado após login verificado.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cache } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", "odds-99play").maybeSingle();
    if (cache && Date.now() - Date.parse(cache.atualizado_em) < PRAZO_MS) return cache.resposta as unknown as { odds: Odd99[]; lidoEm: string };
    const lovable = process.env["LOVABLE_API_KEY"], fc = process.env["FIRECRAWL_API_KEY"];
    if (!lovable || !fc) return { erro: "Conexão de leitura da 99play não configurada." };
    const r = await fetch("https://connector-gateway.lovable.dev/firecrawl/v2/scrape", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovable}`, "X-Connection-Api-Key": fc },
      body: JSON.stringify({ url: "https://99play.io/sports#/overview", formats: ["markdown"], waitFor: 8000, onlyMainContent: false }),
    });
    if (!r.ok) { console.error(`99play [${r.status}]: ${await r.text()}`); return cache ? (cache.resposta as unknown as { odds: Odd99[]; lidoEm: string }) : { erro: `Não foi possível ler a 99play (${r.status}).` }; }
    const corpo = (await r.json()) as { data?: { markdown?: string } };
    const resposta = { odds: lerOdds99(corpo.data?.markdown ?? ""), lidoEm: new Date().toISOString() };
    await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: "odds-99play", resposta: resposta as unknown as Json, atualizado_em: resposta.lidoEm });
    return resposta;
  });
