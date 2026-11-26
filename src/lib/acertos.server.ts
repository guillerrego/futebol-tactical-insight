import { INICIO_ESTATISTICAS_PALPITES, palpitesDoPeriodo, resumoAcertos, type JogoAvaliado } from "./acertos";
import { salvarResultados } from "./ultimos.server";

export async function handleAcertos() {
  const key = process.env["API_FOOTBALL_KEY"];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: prev, error } = await supabaseAdmin.from("previsoes").select("fixture_id, data, hora, payload").gte("data", INICIO_ESTATISTICAS_PALPITES).limit(1000);
  if (error) return Response.json({ erro: "Não foi possível carregar os palpites." }, { status: 500 });
  const comPalpite = palpitesDoPeriodo(prev ?? []).filter((r) => (r.payload as any)?.palpites);
  const ids = comPalpite.map((r) => r.fixture_id);
  const buscar = async () => {
    const { data } = await supabaseAdmin.from("resultados").select("*").in("fixture_id", ids.length ? ids : [0]);
    return new Map((data ?? []).map((r) => [r.fixture_id, r]));
  };
  let res = await buscar();
  // Busca placares que ainda faltam (jogos que já devem ter terminado).
  const faltam = comPalpite.filter((r) => !res.has(r.fixture_id) && new Date(r.hora ?? r.data).getTime() < Date.now() - 2.5 * 3600_000).map((r) => r.fixture_id);
  if (key && faltam.length) {
    for (let i = 0; i < faltam.length; i += 20) {
      const r = await fetch(`https://v3.football.api-sports.io/fixtures?ids=${faltam.slice(i, i + 20).join("-")}`, { headers: { "x-apisports-key": key } })
        .then((x) => x.json()).catch(() => null);
      if (r?.response) await salvarResultados(supabaseAdmin, r.response, true);
    }
    res = await buscar();
  }
  const jogos: (JogoAvaliado & { data: string; liga: string })[] = [];
  for (const r of comPalpite) {
    const f = res.get(r.fixture_id);
    if (!f) continue;
    const p = r.payload as any;
    jogos.push({ data: r.data, liga: p.liga, casa: p.casa, fora: p.fora, gc: f.gols_casa, gf: f.gols_fora,
      palpites: p.palpites, previsto: p.previsaoGols ? { min: p.previsaoGols.min, max: p.previsaoGols.max } : null });
  }
  jogos.sort((a, b) => b.data.localeCompare(a.data));
  const resumo = resumoAcertos(jogos);
  return Response.json({ ...resumo, desde: INICIO_ESTATISTICAS_PALPITES, pendentes: comPalpite.length - jogos.length,
    detalhes: resumo.detalhes.flatMap((d, i) => {
      const jogo = jogos[i];
      return jogo ? [{ ...d, data: jogo.data, liga: jogo.liga }] : [];
    }) });
}
