// Elo e xG do futebol no servidor (pedido do usuário): lê os resultados guardados e as estatísticas da API-Football.
import type { Json } from "@/integrations/supabase/types";
import { calcularElo, type EloTime, type JogoElo, type JogoXg, type XgJogo, mediaXg } from "./forca-futebol";

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

const CHAVE_ELO = "elo-futebol-v1", PRAZO_ELO = 6 * 3600_000, DIAS_ELO = 540;
let eloMemoria: { expira: number; valor: Promise<Map<number, EloTime>> } | null = null;

/** Elo de todos os times com resultado guardado nos últimos 540 dias (6 horas em memória e na base). */
export function eloFutebol(admin: Admin): Promise<Map<number, EloTime>> {
  if (eloMemoria && eloMemoria.expira > Date.now()) return eloMemoria.valor;
  const valor = (async () => {
    const { data: c } = await admin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", CHAVE_ELO).maybeSingle();
    if (c && Date.now() - Date.parse(c.atualizado_em) < PRAZO_ELO) {
      return new Map(Object.entries(c.resposta as Record<string, [number, number]>).map(([id, [elo, jogos]]) => [Number(id), { elo, jogos }]));
    }
    const desde = new Date(Date.now() - DIAS_ELO * 86_400_000).toISOString().slice(0, 10);
    const jogos: JogoElo[] = [];
    for (let pagina = 0; pagina < 60; pagina++) {
      const { data, error } = await admin.from("resultados").select("data, casa_id, fora_id, gols_casa, gols_fora").gte("data", desde)
        .order("data", { ascending: true }).order("fixture_id", { ascending: true }).range(pagina * 1000, pagina * 1000 + 999);
      if (error) throw new Error(error.message);
      jogos.push(...((data ?? []) as JogoElo[]).filter((j) => j.gols_casa !== null && j.gols_fora !== null));
      if (!data || data.length < 1000) break;
    }
    const elo = calcularElo(jogos);
    const compacto = Object.fromEntries([...elo].map(([id, t]) => [id, [Math.round(t.elo * 10) / 10, t.jogos]]));
    await admin.from("analises_futebol_cache").upsert({ chave: CHAVE_ELO, resposta: compacto as unknown as Json, atualizado_em: new Date().toISOString() });
    return elo;
  })();
  eloMemoria = { expira: Date.now() + PRAZO_ELO, valor };
  valor.catch(() => { eloMemoria = null; });
  return valor;
}

/**
 * Médias de xG dos últimos 5 jogos guardados de cada time. O xG de cada jogo encerrado vem de
 * `fixtures/statistics` (tipo "expected_goals") e fica guardado para sempre (`fut-xg:{id}`; vazio quando a liga não
 * tem xG, para não perguntar de novo). No máximo `orcamento` consultas novas à API por vez, para poupar a cota: o
 * que faltar entra nas próximas atualizações da lista.
 */
export async function xgDosTimes(admin: Admin, ids: number[], orcamento = 40) {
  const out = new Map<number, { pro: number; contra: number; jogos: number }>();
  if (!ids.length) return out;
  const lista = [...new Set(ids)].join(",");
  const { data } = await admin.from("resultados").select("fixture_id, data, casa_id, fora_id")
    .or(`casa_id.in.(${lista}),fora_id.in.(${lista})`).order("data", { ascending: false }).limit(5000);
  const linhas = (data ?? []) as (JogoXg & { data: string; fixture_id: number })[];
  const porTime = new Map<number, JogoXg[]>();
  for (const id of new Set(ids)) porTime.set(id, linhas.filter((l) => l.casa_id === id || l.fora_id === id).slice(0, 5).map((l) => ({ fixture: l.fixture_id, casa_id: l.casa_id, fora_id: l.fora_id })));
  const fixtures = [...new Set([...porTime.values()].flat().map((j) => j.fixture))];
  const xg = new Map<number, XgJogo>();
  for (let i = 0; i < fixtures.length; i += 200) {
    const { data: c } = await admin.from("analises_futebol_cache").select("chave, resposta").in("chave", fixtures.slice(i, i + 200).map((f) => `fut-xg:${f}`));
    for (const r of c ?? []) xg.set(Number(r.chave.slice(7)), r.resposta as XgJogo);
  }
  const faltam = fixtures.filter((f) => !xg.has(f)).slice(0, Math.max(0, orcamento));
  if (faltam.length) {
    const { api } = await import("./futebol-especiais.server");
    type StatsApi = { team?: { id?: number }; statistics?: { type?: string; value?: number | string | null }[] }[];
    for (let i = 0; i < faltam.length; i += 3) {
      await Promise.all(faltam.slice(i, i + 3).map(async (f) => {
        const r = await api<StatsApi>(`fixtures/statistics?fixture=${f}`).catch(() => null);
        if (!r) return; // falha da fonte: não guarda, tenta de novo depois
        const x: XgJogo = {};
        for (const s of r) {
          const v = Number.parseFloat(String(s.statistics?.find((y) => y.type === "expected_goals")?.value ?? ""));
          if (s.team?.id && Number.isFinite(v)) x[String(s.team.id)] = v;
        }
        const valor = Object.keys(x).length === 2 ? x : {};
        xg.set(f, valor);
        await admin.from("analises_futebol_cache").upsert({ chave: `fut-xg:${f}`, resposta: valor as unknown as Json, atualizado_em: new Date().toISOString() });
      }));
    }
  }
  for (const [id, jogos] of porTime) { const m = mediaXg(id, jogos, xg); if (m) out.set(id, m); }
  return out;
}
