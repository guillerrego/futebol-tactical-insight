import { calcularMercados } from "./mercados";
import { oddsMercados } from "./odds";
import { mercadosPrincipais, previsaoGols } from "./principais";
import { IDS as LIGAS, salvarResultados, buscarUltimos, ultimosDosTimes } from "./ultimos.server";
import { programacaoValida, dataPermitidaNaFonte } from "./cache-programacao";

const IDS = LIGAS;
// Muda quando a cobertura de campeonatos muda, para renovar também as listas já guardadas.
const COBERTURA_V = 4;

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
    let u = await ultimosDosTimes(supabaseAdmin, ids);
    // Times com menos de 7 jogos salvos: busca o histórico também quando a lista veio do cache.
    const incompletos = ids.filter((id) => id && (u[id]?.jogos.length ?? 0) < 7);
    if (incompletos.length) {
      await buscarUltimos(supabaseAdmin, api, incompletos).catch((e) => console.error("Últimos", e));
      u = await ultimosDosTimes(supabaseAdmin, ids);
    }
    return jogos.map((j) => ({ ...j, ultimosCasa: u[j.casaId], ultimosFora: u[j.foraId],
      ...(() => {
        const e = { casa: j.casa, fora: j.fora, lc: j.lc ?? 0, lf: j.lf ?? 0, ultCasa: u[j.casaId], ultFora: u[j.foraId],
          desfCasa: j.desfalques?.casa?.length ?? 0, desfFora: j.desfalques?.fora?.length ?? 0 };
        return { principais: mercadosPrincipais(e), previsaoGols: previsaoGols(e) };
      })() }));
  };
  // Guarda os palpites principais (85%+) e a previsão de gols, para medir acertos depois.
  const salvarPalpites = async (lista: any[]) => {
    const rows = lista.map(({ ultimosCasa, ultimosFora, ...j }) => ({ fixture_id: j.id, data: String(j.hora).slice(0, 10) || data,
      liga: j.liga, casa: j.casa, fora: j.fora, hora: j.hora,
      payload: { ...j, palpites: j.principais ?? [] } as any }));
    const { error } = await supabaseAdmin.from("previsoes").upsert(rows.map((r) => ({ ...r, data })));
    if (error) console.error("Erro ao salvar palpites", error.message);
  };
  const { data: salvos } = await supabaseAdmin
    .from("previsoes").select("payload, atualizado_em").eq("data", data);
  if (salvos?.length) {
    const antigo = Math.min(...salvos.map((r) => new Date(r.atualizado_em).getTime()));
    const temIds = salvos.every((r) => (r.payload as any)?.casaId);
    // Datas futuras precisam renovar a programação para incluir partidas adicionadas pela fonte.
    if (temIds && !forcar && programacaoValida(data, hoje, antigo, Date.now()) && salvos.every((r) => (r.payload as any)?.desfalques && (r.payload as any)?.oddsV === 2 && (r.payload as any)?.coberturaV === COBERTURA_V)) {
      const jogos = salvos.map((r) => r.payload as any).sort((a, b) => String(a.hora ?? "").localeCompare(String(b.hora ?? "")));
      const finais = await comUltimos(jogos);
      if (data >= hoje && finais.some((j) => !j.palpites)) await salvarPalpites(finais);
      return Response.json({ data, jogos: finais, salvo: true });
    }
  }

  // Only server-approved dates may spend the external statistics quota.
  if (!dataPermitidaNaFonte(data, hoje)) {
    if (salvos?.length) return Response.json({ data, jogos: await comUltimos(salvos.map((r) => r.payload as any)), salvo: true });
    return Response.json({ erro: "Data fora do período disponível." }, { status: 400 });
  }
  const fx = await api(`fixtures?date=${data}&timezone=America/Sao_Paulo`);
  await salvarResultados(supabaseAdmin, fx.response).catch(() => {});
  const jogos = (fx.response as Fx[]).filter((f) => IDS.includes(f.league.id));
  const out = await Promise.all(
    jogos.map(async (f) => {
      const raw = (await api(`predictions?fixture=${f.fixture.id}`).catch(() => null))?.response?.[0];
      const p = raw?.predictions;
      const inj = (await api(`injuries?fixture=${f.fixture.id}`).catch(() => null))?.response ?? [];
      const oddsRaw = (await api(`odds?fixture=${f.fixture.id}`).catch(() => null))?.response?.[0];
      const desf = (id: number) => inj.filter((x: any) => x.team?.id === id).map((x: any) => ({ nome: x.player?.name, motivo: x.player?.reason }));
      const num = (v: unknown) => Number(String(v ?? "").replace("%", "")) || 0;
      const h = raw?.teams?.home?.league?.goals, a = raw?.teams?.away?.league?.goals;
      const lc = (num(h?.for?.average?.home) + num(a?.against?.average?.away)) / 2;
      const lf = (num(a?.for?.average?.away) + num(h?.against?.average?.home)) / 2;
      const pct = (s?: string) => Number(String(s ?? "0").replace("%", "")) || 0;
      const percent = { casa: pct(p?.percent?.home), empate: pct(p?.percent?.draw), fora: pct(p?.percent?.away) };
      return {
        id: f.fixture.id, hora: f.fixture.date, status: f.fixture.status.short,
        liga: f.league.name, ligaLogo: f.league.logo,
        casaId: f.teams.home.id, foraId: f.teams.away.id,
        casa: f.teams.home.name, casaLogo: f.teams.home.logo, fora: f.teams.away.name, foraLogo: f.teams.away.logo,
        placar: f.goals.home === null ? null : `${f.goals.home} × ${f.goals.away}`,
        lc, lf, desfalques: { casa: desf(f.teams.home.id), fora: desf(f.teams.away.id) },
        dadosColetadosEm: new Date().toISOString(),
        contextoEstatistico: { casa: raw?.teams?.home?.league ?? null, fora: raw?.teams?.away?.league ?? null },
        percent, oddsV: 2, coberturaV: COBERTURA_V, oddsMercados: oddsMercados(oddsRaw, f.teams.home.name, f.teams.away.name), dica: p?.advice ?? null, gols: p?.under_over ?? null,
        mercados: calcularMercados(raw, f.teams.home.name, f.teams.away.name),
        melhor: Math.max(percent.casa, percent.empate, percent.fora),
      };
    }),
  );
  out.sort((a, b) => String(a.hora ?? "").localeCompare(String(b.hora ?? "")));
  const res = { data, jogos: out };
  if (out.length) {
    const { error } = await supabaseAdmin.from("previsoes").upsert(
      out.map((j) => ({ fixture_id: j.id, data, liga: j.liga, casa: j.casa, fora: j.fora, hora: j.hora,
        payload: j as any, atualizado_em: new Date().toISOString() })),
    );
    if (error) console.error("Erro ao salvar previsões", error.message);
  }
  const finais = await comUltimos(out, true);
  await salvarPalpites(finais);
  return Response.json({ ...res, jogos: finais });
}
