import { mercadosPrincipais } from "./principais";
import type { DadosAnalise } from "./analise-futebol";

type Cache = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

/** Enrichment is explicit-action only; one-hour cache keeps list polling quota-free. */
export async function enriquecerPartida(id: number, jogo: DadosAnalise, cache: Cache): Promise<DadosAnalise> {
  const chave = `dados-partida:${id}`;
  const { data: salvo } = await cache.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", chave).maybeSingle();
  let dados: Record<string, any> | null = null;
  if (salvo && Date.now() - new Date(salvo.atualizado_em).getTime() < 60 * 60_000) dados = salvo.resposta as Record<string, any>;
  if (!dados) {
    const key = process.env["API_FOOTBALL_KEY"];
    if (!key) return jogo;
    const api = async (path: string) => {
      try {
        const { consultarApiFutebol } = await import("./ritmo-api-futebol.server");
        const r = await consultarApiFutebol(path);
        if (r.status >= 400) return null;
        const res = (r.corpo ?? {}) as { response?: any; errors?: unknown };
        if (res.errors && Object.keys(res.errors).length) return null;
        return res.response ?? null;
      } catch { return null; }
    };
    const fixtures = await api(`fixtures?id=${id}`);
    const f = fixtures?.[0];
    if (!f?.league?.id || !f?.league?.season || !f?.teams?.home?.id || !f?.teams?.away?.id) return jogo;
    const [casa, fora, desfalques] = await Promise.all([
      api(`teams/statistics?league=${f.league.id}&season=${f.league.season}&team=${f.teams.home.id}`),
      api(`teams/statistics?league=${f.league.id}&season=${f.league.season}&team=${f.teams.away.id}`),
      api(`injuries?fixture=${id}`),
    ]);
    const perfil = (s: any) => s ? { jogos: s.fixtures ?? null, gols: s.goals ?? null, formacoes: s.lineups ?? null,
      semSofrerGols: s.clean_sheet ?? null, semMarcar: s.failed_to_score ?? null } : null;
    const lesoes = (teamId: number) => Array.isArray(desfalques) ? [...new Map<string, { nome: string; motivo: string }>(desfalques
      .filter((d: any) => d.team?.id === teamId && d.player?.name)
      .map((d: any) => [d.player.name, { nome: d.player.name, motivo: d.player.reason ?? "Motivo não informado" }] as const)).values()] : null;
    dados = { contextoEstatistico: { casa: perfil(casa), fora: perfil(fora) }, dadosColetadosEm: new Date().toISOString(),
      status: f.fixture?.status?.short ?? jogo.status, hora: f.fixture?.date ?? jogo.hora,
      desfalques: { casa: lesoes(f.teams.home.id), fora: lesoes(f.teams.away.id) } };
    const { error } = await cache.from("analises_futebol_cache").upsert({ chave, resposta: dados, atualizado_em: new Date().toISOString() });
    if (error) console.error("Não foi possível guardar os dados complementares da partida.");
  }
  const resultado: DadosAnalise = { ...jogo, contextoEstatistico: dados["contextoEstatistico"],
    dadosColetadosEm: dados["dadosColetadosEm"], status: dados["status"], hora: dados["hora"] };
  const lesoes = dados["desfalques"];
  resultado.desfalques = { casa: lesoes?.casa ?? jogo.desfalques?.casa ?? [], fora: lesoes?.fora ?? jogo.desfalques?.fora ?? [] };
  const c = dados["contextoEstatistico"]?.casa?.gols, f = dados["contextoEstatistico"]?.fora?.gols;
  const taxa = (a: unknown, b: unknown) => {
    if (a == null || b == null || !Number.isFinite(Number(a)) || !Number.isFinite(Number(b))) return null;
    return (Number(a) + Number(b)) / 2;
  };
  const lc = taxa(c?.for?.average?.home, f?.against?.average?.away);
  const lf = taxa(f?.for?.average?.away, c?.against?.average?.home);
  if (lc !== null && lf !== null) {
    resultado.lc = lc; resultado.lf = lf;
    resultado.principais = mercadosPrincipais({ casa: jogo.casa, fora: jogo.fora, lc, lf,
      ultCasa: jogo.ultimosCasa, ultFora: jogo.ultimosFora,
      desfCasa: resultado.desfalques.casa.length, desfFora: resultado.desfalques.fora.length });
  }
  return resultado;
}