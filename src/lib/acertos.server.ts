import { INICIO_ESTATISTICAS_PALPITES, palpitesDoPeriodo, resumoAcertos, type JogoAvaliado } from "./acertos";
import { salvarResultados } from "./ultimos.server";

type PalpiteEV = { id: number; data: string; hora: string; casa: string; fora: string; liga: string; nome: string; prob: number; odd?: number };

/** Estatísticas dos palpites: somente as oportunidades EV+ da 99play registradas antes do jogo. */
export async function handleAcertos(atualizarFonte = false) {
  const key = process.env["API_FOOTBALL_KEY"];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // O banco devolve no máximo 1000 linhas por consulta: lê em páginas, senão os palpites novos param de entrar.
  const rows: { resposta: unknown }[] = [];
  for (let inicio = 0; inicio < 100_000; inicio += 1000) {
    const { data, error } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "ev-palpite:%").order("chave").range(inicio, inicio + 999);
    if (error) return Response.json({ erro: "Não foi possível carregar os palpites." }, { status: 500 });
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const palpites = palpitesDoPeriodo((rows ?? []).map((r) => r.resposta as unknown as PalpiteEV).filter((p) => p?.data && p.casa && p.fora));
  const porJogo = new Map<number, PalpiteEV[]>();
  for (const p of palpites) porJogo.set(p.id, [...(porJogo.get(p.id) ?? []), p]);
  const ids = [...porJogo.keys()];
  const buscar = async () => {
    // Em lotes de 200 ids (consulta muito grande falha ou volta cortada em 1000 linhas).
    const mapa = new Map<number, { fixture_id: number; gols_casa: number; gols_fora: number }>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await supabaseAdmin.from("resultados").select("*").in("fixture_id", ids.slice(i, i + 200));
      for (const r of data ?? []) mapa.set(r.fixture_id, r);
    }
    return mapa;
  };
  let res = await buscar();
  // Jogos já encerrados sem placar guardado: até 100 por vez (os mais recentes primeiro), para não gastar a cota de uma só vez.
  const faltam = ids.filter((id) => !res.has(id) && new Date(porJogo.get(id)![0]!.hora).getTime() < Date.now() - 2.5 * 3600_000)
    .sort((a, b) => porJogo.get(b)![0]!.hora.localeCompare(porJogo.get(a)![0]!.hora)).slice(0, 100);
  if (atualizarFonte && key && faltam.length) {
    for (let i = 0; i < faltam.length; i += 20) {
      const r = await fetch(`https://v3.football.api-sports.io/fixtures?ids=${faltam.slice(i, i + 20).join("-")}`, { headers: { "x-apisports-key": key } })
        .then((x) => x.json()).catch(() => null);
      if (r?.response) await salvarResultados(supabaseAdmin, r.response, true);
    }
    res = await buscar();
  }
  const jogos: (JogoAvaliado & { data: string; liga: string })[] = [];
  for (const [id, lista] of porJogo) {
    const f = res.get(id);
    const p = lista[0]!;
    if (!f) continue;
    jogos.push({ data: p.data, liga: p.liga, casa: p.casa, fora: p.fora, gc: f.gols_casa, gf: f.gols_fora, palpites: lista.map((x) => ({ nome: x.nome, prob: x.prob, ...(x.odd ? { odd: x.odd } : {}) })), previsto: null });
  }
  jogos.sort((a, b) => b.data.localeCompare(a.data));
  const resumo = resumoAcertos(jogos);
  return Response.json({ ...resumo, desde: INICIO_ESTATISTICAS_PALPITES, pendentes: porJogo.size - jogos.length,
    detalhes: resumo.detalhes.flatMap((d, i) => { const j = jogos[i]; return j ? [{ ...d, data: j.data, liga: j.liga }] : []; }) });
}
