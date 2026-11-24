import { calcularMercados } from "./mercados";

const IDS = [71, 72, 2, 140, 78, 39, 13, 11, 135, 475, 73];
const cache = new Map<string, { t: number; data: unknown }>();

type Fx = { fixture: { id: number; date: string; status: { short: string } };
  league: { id: number; name: string; logo: string };
  teams: { home: { name: string; logo: string }; away: { name: string; logo: string } };
  goals: { home: number | null; away: number | null } };

export async function handleJogos(request: Request) {
  const key = process.env["API_FOOTBALL_KEY"];
  if (!key) return Response.json({ erro: "Estatísticas não configuradas." }, { status: 500 });
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const data = new URL(request.url).searchParams.get("data") ?? hoje;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return Response.json({ erro: "Data inválida." }, { status: 400 });
  const c = cache.get("v2" + data);
  if (c && Date.now() - c.t < 30 * 60_000) return Response.json(c.data);

  const api = async (path: string) => {
    const r = await fetch(`https://v3.football.api-sports.io/${path}`, { headers: { "x-apisports-key": key } });
    return (await r.json()) as { response: any[]; errors: unknown };
  };
  const fx = await api(`fixtures?date=${data}&timezone=America/Sao_Paulo`);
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
  if (out.length) cache.set("v2" + data, { t: Date.now(), data: res });
  return Response.json(res);
}
