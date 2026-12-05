import type { Json } from "@/integrations/supabase/types";
import { compactarBoxscoreNBA, type BoxscoreCompactoNBA } from "./nba-jogadores";
import { liquidarApostaNBA } from "./nba-liquidacao";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const LIMITE_ESPN = 100_000_000;
const CHAVE = (id: string) => `nba-box:${id}`;
// Jogo que ainda não terminou: não consulta de novo por 5 minutos (a lista de apostas atualiza a cada 30 s).
const emAndamento = new Map<string, number>();

type Summary = { header?: { competitions?: { date?: string; status?: { type?: { completed?: boolean } } }[] } };

/** Boxscore final de um jogo da NBA, com os nomes dos times; null se o jogo ainda não terminou. */
export async function boxscoreFinal(id: string, supabaseAdmin: any): Promise<BoxscoreCompactoNBA | null> {
  const { data } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", CHAVE(id)).maybeSingle();
  const salvo = data?.resposta as BoxscoreCompactoNBA | undefined;
  if (salvo?.nomes) return salvo;
  if ((emAndamento.get(id) ?? 0) > Date.now()) return null;
  try {
    const r = await fetch(`${ESPN}/summary?event=${id}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CraqueIA/1.0)", Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return salvo ?? null;
    const j = (await r.json()) as Summary;
    const comp = j.header?.competitions?.[0];
    if (!comp?.status?.type?.completed) {
      if (emAndamento.size > 500) emAndamento.clear();
      emAndamento.set(id, Date.now() + 5 * 60_000);
      return null;
    }
    const b = compactarBoxscoreNBA(j, id, salvo?.hora ?? comp.date ?? "");
    if (!Object.keys(b.times).length) return salvo ?? null;
    await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: CHAVE(id), resposta: b as unknown as Json, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
    return b;
  } catch { return salvo ?? null; }
}

/** Confere sozinho as apostas pendentes só de NBA (simples ou múltiplas) pelo boxscore final da ESPN. */
export async function liquidarApostasNBA(supabase: any, apostas: any[]) {
  const pernasDe = (a: any): { fixture_id: number; mercado: string }[] => Array.isArray(a.pernas) ? a.pernas : [{ fixture_id: Number(a.fixture_id), mercado: a.mercado }];
  const pend = apostas.filter((a) => a.status === "pendente" && pernasDe(a).every((p) => Number(p.fixture_id) >= LIMITE_ESPN));
  if (!pend.length) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const ids = [...new Set(pend.flatMap((a) => pernasDe(a).map((p) => String(p.fixture_id))))];
  const boxes = new Map<number, BoxscoreCompactoNBA>();
  for (let i = 0; i < ids.length; i += 4) {
    const lote = await Promise.all(ids.slice(i, i + 4).map(async (id) => [id, await boxscoreFinal(id, supabaseAdmin)] as const));
    for (const [id, b] of lote) if (b) boxes.set(Number(id), b);
  }
  for (const a of pend) {
    const st = liquidarApostaNBA(pernasDe(a), boxes);
    if (!st) continue;
    const { error } = await supabase.from("apostas").update({ status: st }).eq("id", a.id).eq("user_id", a.user_id);
    if (!error) a.status = st;
  }
}
