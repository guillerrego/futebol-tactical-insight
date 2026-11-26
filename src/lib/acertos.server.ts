import { z } from "zod";
import { INICIO_ESTATISTICAS_PALPITES } from "./acertos";
import { resumoAcertosIA } from "./acertos-ia";
import { analiseSalvaSchema, type AnaliseSalva } from "./oportunidades-inicio";
import { podeConferirResultado } from "./liquidacao";
import { salvarResultados } from "./ultimos.server";

const respostaSchema = analiseSalvaSchema.omit({ recebidaEm: true, jogo: true });
const partidaSchema = z.object({ casa: z.string(), fora: z.string() });

export async function estatisticasDosPalpitesIA() {
  // Internal cache access is used only to publish aggregate recommendation outcomes.
  // No account snapshots, prompts, analysis prose or cache keys leave this handler.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: previsoes, error } = await supabaseAdmin.from("previsoes")
    .select("fixture_id, hora, data, payload").gte("data", INICIO_ESTATISTICAS_PALPITES).limit(1000);
  if (error) throw new Error("Não foi possível carregar os jogos dos palpites.");
  const partidas = new Map((previsoes ?? []).map((p) => [p.fixture_id, p]));
  const { data: cache, error: erroCache } = await supabaseAdmin.from("analises_futebol_cache")
    .select("chave, resposta").neq("chave", "gateway-bloqueado").order("atualizado_em", { ascending: true }).limit(1000);
  if (erroCache) throw new Error("Não foi possível carregar os palpites enviados pela IA.");
  const analises: Record<number, AnaliseSalva> = {};
  for (const item of cache ?? []) {
    const id = Number(item.chave.split(":")[0]);
    const previsao = partidas.get(id);
    const resposta = respostaSchema.safeParse(item.resposta);
    const jogo = partidaSchema.safeParse(previsao?.payload);
    if (!previsao?.hora || !resposta.success || !jogo.success || Date.parse(resposta.data.geradaEm) >= Date.parse(previsao.hora)) continue;
    const anterior = analises[id];
    // Reanalysis cannot duplicate or erase an already emitted pick; keep its first probability.
    analises[id] = {
      ...resposta.data, recebidaEm: anterior?.recebidaEm ?? Date.parse(resposta.data.geradaEm),
      geradaEm: anterior?.geradaEm ?? resposta.data.geradaEm,
      analise: { ...resposta.data.analise, oportunidades: [...(anterior?.analise.oportunidades ?? []), ...resposta.data.analise.oportunidades] },
      mercados: [...(anterior?.mercados ?? []), ...resposta.data.mercados.filter((m) => resposta.data.analise.oportunidades.some((o) => o.nome === m.nome))],
      jogo: { id, ...jogo.data, hora: previsao.hora, status: "NS", mercados: [] },
    };
  }
  const ids = Object.values(analises).filter((a) => a.analise.oportunidades.length && podeConferirResultado(a.jogo?.hora, Date.now())).flatMap((a) => a.jogo ? [a.jogo.id] : []);
  const buscar = async () => {
    if (!ids.length) return [];
    const { data, error: falha } = await supabaseAdmin.from("resultados").select("fixture_id, gols_casa, gols_fora, liga").in("fixture_id", ids);
    if (falha) throw new Error("Não foi possível carregar os resultados.");
    return data ?? [];
  };
  let placares = await buscar();
  const encontrados = new Set(placares.map((p) => p.fixture_id));
  const faltam = ids.filter((id) => !encontrados.has(id));
  const key = process.env["API_FOOTBALL_KEY"];
  if (key && faltam.length) {
    for (let i = 0; i < faltam.length; i += 20) {
      const resposta = await fetch(`https://v3.football.api-sports.io/fixtures?ids=${faltam.slice(i, i + 20).join("-")}`, { headers: { "x-apisports-key": key } });
      if (!resposta.ok) continue;
      const payload = await resposta.json() as { response?: unknown[] };
      if (Array.isArray(payload.response)) await salvarResultados(supabaseAdmin, payload.response, true);
    }
    placares = await buscar();
  }
  return resumoAcertosIA(analises, placares, Date.now());
}
