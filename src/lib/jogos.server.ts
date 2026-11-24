import { calcularMercados } from "./mercados";
import { IDS as LIGAS, salvarResultados, buscarUltimos, ultimosDosTimes } from "./ultimos.server";

const IDS = LIGAS;

type Fx = { fixture: { id: number; date: string; status: { short: string } };
  league: { id: number; name: string; logo: string };
  teams: { home: { id: number; name: string; logo: string }; away: { id: number; name: string; logo: string } };
  goals: { home: number | null; away: number | null } };

export async function handleJogos(request: Request, forcar = false) {
  const key = process.env["API_FOOTBALL_KEY"];
  if (!key) return Response.json({ erro: "Estatísticas não configuradas." }, { status: 500 });
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const data = new URL(request.url).searchParams.get("data") ?? hoje;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return Response.json({ erro: "Data inválida." }, { status: 400 });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const api = async (path: string) => {
    const r = await fetch(`https://v3.football.api-sports.io/${path}`, { headers: { "x-apisports-key": key } });
    return (await r.json()) as { response: any[]; errors: unknown };
  };
  const comUltimos = async (jogos: any[], buscar = false) => {
    const ids = jogos.flatMap((j) => [j.casaId, j.foraId]);
    if (buscar) await buscarUltimos(supabaseAdmin, api, ids).catch((e) => console.error("Últimos", e));
    const u = await ultimosDosTimes(supabaseAdmin, jogos.flatMap((j) => [j.casaId, j.foraId]));
    return jogos.map((j) => ({ ...j, ultimosCasa: u[j.casaId], ultimosFora: u[j.foraId] }));
  };
  const { data: salvos } = await supabaseAdmin
    .from("previsoes").select("payload, atualizado_em").eq("data", data);
  if (salvos?.length) {
    const antigo = Math.min(...salvos.map((r) => new Date(r.atualizado_em).getTime()));
    const temIds = salvos.every((r) => (r.payload as any)?.casaId);
    // Atualização só às 00:00 e 12:00 (agendada); fora disso lê do banco.
    void antigo;
    if (temIds && !forcar) {
      const jogos = salvos.map((r) => r.payload as any).sort((a, b) => b.melhor - a.melhor);
      return Response.json({ data, jogos: await comUltimos(jogos), salvo: true });
    }
  }

  const fx = await api(`fixtures?date=${data}&timezone=America/Sao_Paulo`);
  await salvarResultados(supabaseAdmin, fx.response).catch(() => {});
  const jogos = (fx.response as Fx[]).filter((f) => IDS.includes(f.league.id)).slice(0, 30);
  const out = await Promise.all(
    jogos.map(async (f) => {
      const raw = (await api(`predictions?fixture=${f.fixture.id}`).catch(() => null))?.response?.[0];
      const p = raw?.predictions;
      const pct = (s?: string) => Number(String(s ?? "0").replace("%", "")) || 0;
      const percent = { casa: pct(p?.percent?.home), empate: pct(p?.percent?.draw), fora: pct(p?.percent?.away) };
      return {
        id: f.fixture.id, hora: f.fixture.date, status: f.fixture.status.short,
        liga: f.league.name, ligaLogo: f.league.logo,
        casaId: f.teams.home.id, foraId: f.teams.away.id,
        casa: f.teams.home.name, casaLogo: f.teams.home.logo, fora: f.teams.away.name, foraLogo: f.teams.away.logo,
        placar: f.goals.home === null ? null : `${f.goals.home} × ${f.goals.away}`,
        percent, dica: p?.advice ?? null, gols: p?.under_over ?? null,
        mercados: calcularMercados(raw, f.teams.home.name, f.teams.away.name),
        melhor: Math.max(percent.casa, percent.empate, percent.fora),
      };
    }),
  );
  out.sort((a, b) => b.melhor - a.melhor);
  const res = { data, jogos: out };
  if (out.length) {
    const { error } = await supabaseAdmin.from("previsoes").upsert(
      out.map((j) => ({ fixture_id: j.id, data, liga: j.liga, casa: j.casa, fora: j.fora, hora: j.hora,
        payload: j as any, atualizado_em: new Date().toISOString() })),
    );
    if (error) console.error("Erro ao salvar previsões", error.message);
  }
  return Response.json({ ...res, jogos: await comUltimos(out, true) });
}
