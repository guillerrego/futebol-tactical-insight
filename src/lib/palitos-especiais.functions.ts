import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";

/**
 * Palitos de 1º tempo, 2º tempo, escanteios e cartões (16/12/2026, pedido do usuário). Para cada jogo pedido, os
 * últimos 10 jogos encerrados de cada time (tabela `resultados`) com o detalhe de cada um, lido da API-Football em
 * lote (`fixtures?ids=`, até 20 por consulta, com placar do intervalo, estatísticas e eventos) e guardado para sempre
 * em `fut-det:{id}`. Escanteios só do jogo inteiro (a fonte não separa por tempo); cartões por tempo pelos eventos.
 */
export type DetalheJogoFut = {
  /** Gols do mandante/visitante no 1º tempo e no jogo (90 minutos). */
  ht: [number, number]; ft: [number, number];
  /** Escanteios e cartões (amarelo + vermelho) do mandante/visitante; null quando a fonte não tem. */
  esc: [number, number] | null; car: [number, number] | null;
  /** Cartões no 1º tempo (mandante/visitante), pelos eventos. */
  car1: [number, number] | null;
  casaId: number; foraId: number;
};
export type JogoPassadoFut = { data: string; adversario: string; gp1: number; gc1: number; gp2: number; gc2: number; esc: number | null; car: number | null; car1: number | null; car2: number | null };
export type PalitosEspeciais = Record<number, { casa: JogoPassadoFut[]; fora: JogoPassadoFut[]; incompleto?: boolean }>;

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];
type FixtureApi = {
  fixture?: { id?: number; status?: { short?: string } };
  teams?: { home?: { id?: number }; away?: { id?: number } };
  score?: { halftime?: { home?: number | null; away?: number | null }; fulltime?: { home?: number | null; away?: number | null } };
  goals?: { home?: number | null; away?: number | null };
  statistics?: { team?: { id?: number }; statistics?: { type?: string; value?: number | string | null }[] }[];
  events?: { type?: string; time?: { elapsed?: number | null }; team?: { id?: number } }[];
};

export function lerDetalheFut(f: FixtureApi): DetalheJogoFut | null {
  const st = f.fixture?.status?.short ?? "";
  if (!["FT", "AET", "PEN"].includes(st)) return null;
  const h = f.score?.halftime, ft = st === "FT" ? f.goals : f.score?.fulltime;
  const casaId = f.teams?.home?.id, foraId = f.teams?.away?.id;
  if (typeof h?.home !== "number" || typeof h?.away !== "number" || typeof ft?.home !== "number" || typeof ft?.away !== "number" || !casaId || !foraId) return null;
  const est = (id: number, tipo: string) => {
    const s = f.statistics?.find((x) => x.team?.id === id)?.statistics?.find((x) => x.type === tipo)?.value;
    return s === undefined ? null : Number.parseFloat(String(s ?? 0)) || 0;
  };
  const escC = est(casaId, "Corner Kicks"), escF = est(foraId, "Corner Kicks");
  const carta = (id: number) => { const a = est(id, "Yellow Cards"), v = est(id, "Red Cards"); return a === null && v === null ? null : (a ?? 0) + (v ?? 0); };
  const carC = carta(casaId), carF = carta(foraId);
  const cartoes = (f.events ?? []).filter((e) => e.type === "Card");
  const car1 = f.events ? [casaId, foraId].map((id) => cartoes.filter((e) => e.team?.id === id && (e.time?.elapsed ?? 99) <= 45).length) as [number, number] : null;
  return { ht: [h.home, h.away], ft: [ft.home, ft.away], esc: escC === null || escF === null ? null : [escC, escF], car: carC === null || carF === null ? null : [carC, carF], car1, casaId, foraId };
}

/** Último erro da API (para diagnóstico na rota de teste). */
export let ultimoErroEspeciais = "";

async function detalhes(admin: Admin, ids: number[]): Promise<Map<number, DetalheJogoFut>> {
  const out = new Map<number, DetalheJogoFut>();
  if (!ids.length) return out;
  const { data: guardados } = await admin.from("analises_futebol_cache").select("chave, resposta").in("chave", ids.map((id) => `fut-det:${id}`));
  for (const g of guardados ?? []) out.set(Number(g.chave.slice(8)), g.resposta as unknown as DetalheJogoFut);
  const faltam = ids.filter((id) => !out.has(id));
  const { api } = await import("./futebol-especiais.server");
  for (let i = 0; i < faltam.length && i < 60; i += 20) {
    const lote = faltam.slice(i, i + 20);
    // Limite por minuto da API (outras partes do app consultando ao mesmo tempo): espera e tenta mais uma vez.
    let r: FixtureApi[] | null = null;
    for (let t = 0; t < 2 && !r; t++) {
      r = await api<FixtureApi[]>(`fixtures?ids=${lote.join("-")}`).catch((e: unknown) => { ultimoErroEspeciais = e instanceof Error ? e.message : String(e); return null; });
      if (!r && t === 0 && /minuto/i.test(ultimoErroEspeciais)) await new Promise((ok) => setTimeout(ok, 8_000)); else if (!r) break;
    }
    const linhas: { chave: string; resposta: Json; atualizado_em: string }[] = [];
    for (const f of r ?? []) {
      const d = f.fixture?.id ? lerDetalheFut(f) : null;
      if (!d || !f.fixture?.id) continue;
      out.set(f.fixture.id, d);
      linhas.push({ chave: `fut-det:${f.fixture.id}`, resposta: d as unknown as Json, atualizado_em: new Date().toISOString() });
    }
    if (linhas.length) await admin.from("analises_futebol_cache").upsert(linhas, { onConflict: "chave" });
  }
  return out;
}

export async function palitosEspeciaisInterno(fixtures: number[]): Promise<PalitosEspeciais> {
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { data: prev } = await admin.from("previsoes").select("fixture_id, data, payload").in("fixture_id", fixtures);
  const jogos = (prev ?? []).flatMap((p) => {
    const pl = p.payload as { casaId?: number; foraId?: number; hora?: string } | null;
    return pl?.casaId && pl.foraId ? [{ fixture: p.fixture_id, casaId: pl.casaId, foraId: pl.foraId, data: String(pl.hora ?? p.data).slice(0, 10) }] : [];
  });
  const times = [...new Set(jogos.flatMap((j) => [j.casaId, j.foraId]))];
  if (!times.length) return {};
  const lista = (col: "casa_id" | "fora_id") => admin.from("resultados").select("fixture_id, data, casa, fora, casa_id, fora_id").in(col, times).order("data", { ascending: false }).limit(1000);
  const [a, b] = await Promise.all([lista("casa_id"), lista("fora_id")]);
  const rows = [...(a.data ?? []), ...(b.data ?? [])];
  const porTime = new Map<number, typeof rows>();
  for (const j of jogos) for (const t of [j.casaId, j.foraId]) {
    if (porTime.has(t)) continue;
    const vistos = new Set<number>();
    porTime.set(t, rows.filter((r) => (r.casa_id === t || r.fora_id === t) && r.data < j.data && !vistos.has(r.fixture_id) && vistos.add(r.fixture_id))
      .sort((x, y) => y.data.localeCompare(x.data)).slice(0, 10));
  }
  const det = await detalhes(admin, [...new Set([...porTime.values()].flat().map((r) => r.fixture_id))]);
  const doTime = (t: number): JogoPassadoFut[] => (porTime.get(t) ?? []).flatMap((r) => {
    const d = det.get(r.fixture_id);
    if (!d) return [];
    const m = d.casaId === t ? 0 : 1, o = 1 - m;
    return [{ data: r.data, adversario: m === 0 ? r.fora : r.casa, gp1: d.ht[m]!, gc1: d.ht[o]!, gp2: d.ft[m]! - d.ht[m]!, gc2: d.ft[o]! - d.ht[o]!,
      esc: d.esc ? d.esc[0] + d.esc[1] : null, car: d.car ? d.car[0] + d.car[1] : null,
      car1: d.car1 ? d.car1[0] + d.car1[1] : null, car2: d.car && d.car1 ? Math.max(0, d.car[0] + d.car[1] - d.car1[0] - d.car1[1]) : null }];
  }).reverse();
  // Incompleto = algum jogo passado ficou sem detalhe (a tela pergunta de novo em instantes).
  const incompleto = (t: number) => (porTime.get(t) ?? []).some((r) => !det.has(r.fixture_id));
  return Object.fromEntries(jogos.map((j) => [j.fixture, { casa: doTime(j.casaId), fora: doTime(j.foraId), ...(incompleto(j.casaId) || incompleto(j.foraId) ? { incompleto: true } : {}) }]));
}

export const palitosEspeciais = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ fixtures: z.array(z.number().int().positive()).max(12) }))
  .handler(({ data }) => palitosEspeciaisInterno(data.fixtures));
