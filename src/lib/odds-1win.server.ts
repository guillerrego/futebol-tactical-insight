import type { Jogo1wFut, Jogo1wNBA } from "./odds-1win";

/** Lê as odds da 1win que a IA de futebol e NBA guardou (só se tiverem menos de 2 h). Memória de 2 min. */
let cache: { em: number; fut: Record<string, Jogo1wFut>; nba: Record<string, Jogo1wNBA> } | null = null;
export async function odds1winGuardadas() {
  if (cache && Date.now() - cache.em < 2 * 60_000) return cache;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: { dados?: { jogos?: Record<string, unknown> }; atualizado_em?: string } | null }> } } } };
  const ler = async (tabela: string) => {
    const { data } = await db.from(tabela).select("dados, atualizado_em").eq("id", "odds1w").maybeSingle();
    if (!data?.atualizado_em || Date.now() - Date.parse(data.atualizado_em) > 2 * 3600_000) return {};
    return (data.dados?.jogos ?? {}) as Record<string, never>;
  };
  const [fut, nba] = await Promise.all([ler("ia_fut_modelo").catch(() => ({})), ler("ia_nba_modelo").catch(() => ({}))]);
  cache = { em: Date.now(), fut, nba };
  return cache;
}

/** Odd da 1win de cada item (mesma ordem; null sem jogo/mercado). `fixture` = id do jogo (API-Football / ESPN). */
export async function odds1winInterno(itens: { esporte: "futebol" | "nba"; fixture?: number | undefined; jogo: string; mercado: string; hora?: string | undefined }[]) {
  const { fut, nba } = await odds1winGuardadas();
  const { odd1winFut, odd1winNBA } = await import("./odds-1win");
  const { timesDoJogo } = await import("./odds-velvet.functions");
  return itens.map((i) => {
    if (!i.fixture || (i.hora && Date.parse(i.hora) < Date.now())) return null;
    const { casa, fora } = timesDoJogo(i.jogo);
    if (i.esporte === "futebol") { const j = fut[String(i.fixture)]; return (j?.m && odd1winFut(j, casa, fora, i.mercado)) || null; }
    const j = nba[String(i.fixture)];
    return (j && odd1winNBA(j, casa, fora, i.mercado)) || null;
  });
}

/** Link do jogo na 1win (futebol e NBA), quando guardado. */
export async function links1win(fixtures: number[]) {
  const { fut, nba } = await odds1winGuardadas();
  return Object.fromEntries(fixtures.flatMap((f) => { const u = fut[String(f)]?.url ?? nba[String(f)]?.url; return u ? [[f, u]] : []; }));
}
