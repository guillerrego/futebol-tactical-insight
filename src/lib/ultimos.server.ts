import { resumoUltimos, type Resultado } from "./ultimos";
import { golsNoventa } from "./gols-90";
import { ligaCoberta } from "./ligas-sulamericanas";

// 71/72 Brasileirão A/B · 2 Champions · 3 Europa League · 140 LaLiga · 78 Bundesliga · 79 Bundesliga 2 · 39 Premier · 40 Championship
// 13/11 Libertadores/Sula · 135 Serie A · 475 Paulista A1 · 73 Copa do Brasil · 128 Argentina · 239 Colômbia · 61 Ligue 1
// 207 Suíça · 94 Portugal · 262 Liga MX · 307 Pro League da Arábia Saudita · 119 Superliga da Dinamarca · 253 MLS
// 143 Copa do Rei (Espanha) · 81 DFB-Pokal (Alemanha) · 45 FA Cup (Inglaterra) · 137 Coppa Italia · 48 EFL Cup (Inglaterra) · 848 UEFA Conference League
// Primeira divisão de Bolívia, Chile, Equador, Paraguai e Uruguai: por país + nome (`ligaCoberta`), não por id.
export const IDS = [71, 72, 2, 3, 140, 78, 79, 39, 40, 13, 11, 135, 475, 73, 128, 239, 61, 207, 94, 262, 307, 119, 253, 143, 81, 45, 137, 48, 848];
const DIAS_ATRAS = 60;
const MAX_POR_VEZ = 5;

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];
type Api = (path: string) => Promise<{ response: any[] }>;

export async function salvarResultados(admin: Admin, fixtures: any[], todasLigas = false) {
  const rows = fixtures
    .filter((f) => (todasLigas || ligaCoberta(IDS, f.league)) && ["FT", "AET", "PEN"].includes(f.fixture.status.short) && f.goals.home !== null)
    .flatMap((f) => {
      const gols = golsNoventa(f);
      if (gols.home === null || gols.away === null) return [];
      return [{
        fixture_id: f.fixture.id, data: String(f.fixture.date).slice(0, 10), liga: f.league.name,
        casa_id: f.teams.home.id, casa: f.teams.home.name, fora_id: f.teams.away.id, fora: f.teams.away.name,
        gols_casa: gols.home, gols_fora: gols.away,
      }];
    });
  if (rows.length) {
    const { error } = await admin.from("resultados").upsert(rows);
    if (error) console.error("Erro ao salvar resultados", error.message);
  }
}

/** Busca aos poucos os dias passados ainda não salvos (poucos por vez, para poupar o limite diário). */
export async function sincronizar(admin: Admin, api: Api, hoje: string) {
  const dias = Array.from({ length: DIAS_ATRAS }, (_, i) => {
    const d = new Date(`${hoje}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (i + 1));
    return d.toISOString().slice(0, 10);
  });
  const { data: feitos } = await admin.from("dias_sincronizados").select("data").gte("data", dias[dias.length - 1]!);
  const ja = new Set((feitos ?? []).map((r) => r.data));
  for (const dia of dias.filter((d) => !ja.has(d)).slice(0, MAX_POR_VEZ)) {
    const res = await api(`fixtures?date=${dia}&timezone=America/Sao_Paulo`).catch(() => null);
    if (!res?.response) break;
    await salvarResultados(admin, res.response);
    await admin.from("dias_sincronizados").upsert({ data: dia });
  }
}

export async function ultimosDosTimes(admin: Admin, ids: number[]) {
  if (!ids.length) return {};
  const lista = ids.join(",");
  // O banco devolve no máximo 1.000 linhas por consulta: lê em páginas (até 5.000) para todos os times terem os 10 jogos.
  const rows: Resultado[] = [];
  for (let de = 0; de < 5000; de += 1000) {
    const { data } = await admin.from("resultados").select("*")
      .or(`casa_id.in.(${lista}),fora_id.in.(${lista})`).order("data", { ascending: false }).order("fixture_id", { ascending: false }).range(de, de + 999);
    rows.push(...((data ?? []) as Resultado[]));
    if (!data || data.length < 1000) break;
  }
  return Object.fromEntries(ids.map((id) => [id, resumoUltimos(rows, id)]));
}

const buscados = new Map<number, number>();
/** Plano Pro: busca direto os últimos 10 jogos (temporada atual) de cada time, no máximo 1x por hora (7 na tela, 10 na conta). */
export async function buscarUltimos(admin: Admin, api: Api, ids: number[]) {
  const agora = Date.now();
  const faltam = [...new Set(ids)].filter((id) => id && agora - (buscados.get(id) ?? 0) > 60 * 60_000);
  const todos: any[] = [];
  // Poucas consultas por vez: dezenas em paralelo estouravam o limite por minuto e alguns times ficavam sem histórico.
  for (let i = 0; i < faltam.length; i += 5) {
    await Promise.all(faltam.slice(i, i + 5).map(async (id) => {
      const res = await api(`fixtures?team=${id}&last=10&timezone=America/Sao_Paulo`).catch(() => null);
      buscados.set(id, agora);
      if (res?.response?.length) todos.push(...res.response);
    }));
  }
  // Grava tudo de uma vez: dois times que se enfrentaram trazem a mesma partida,
  // e salvá-las ao mesmo tempo faz uma das duas gravações ser rejeitada.
  const vistos = new Set<number>();
  const unicos = todos.filter((f) => !vistos.has(f.fixture.id) && (vistos.add(f.fixture.id), true));
  if (unicos.length) await salvarResultados(admin, unicos, true);
}
