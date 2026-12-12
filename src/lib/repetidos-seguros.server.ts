import { palpitesRepetidos, lugaresDe, type ItemConfluencia, type RepetidoGuardado } from "./confluencia";
import { candidatos99, oportunidadesEV, type OportunidadeEV } from "./odds-99play";
import { cotacoesSimples, cotacoesDupla } from "./cotacoes";
import { dataCalendario } from "./seguranca-esportes";
import { dataPermitidaNaFonte } from "./cache-programacao";

/** All shared measurements and source labels come from server calculations, never the submitted list. */
export async function repetidosVerificados(data: string): Promise<RepetidoGuardado[]> {
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  if (!dataCalendario(data) || data < hoje || !dataPermitidaNaFonte(data, hoje)) return [];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { carregarOdds99 } = await import("./odds-99play.functions");
  const { carregarConfluenciaFutebol } = await import("./palpites-dia.functions");
  const { carregarTabelasCalibracao } = await import("./calibracao.functions");
  const { chanceCorrigida } = await import("./calibracao");
  const { data: rows } = await supabaseAdmin.from("previsoes").select("payload, hora").eq("data", data);
  type Jogo = Parameters<typeof candidatos99>[0][number] & { hora: string };
  const jogos = (rows ?? []).flatMap((r) => {
    const j = r.payload as unknown as Jogo;
    return r.hora && Date.parse(r.hora) > Date.now() && j?.percent && !j.placar ? [{ ...j, hora: r.hora }] : [];
  });
  if (!jogos.length) return [];
  const [odds, fontes, tabelas] = await Promise.all([
    carregarOdds99({ jogos: jogos.map((j) => ({ casa: j.casa, fora: j.fora, fixture: j.id })) }),
    carregarConfluenciaFutebol(data), carregarTabelasCalibracao(),
  ]);
  const corrigir = (p: number) => chanceCorrigida(p, tabelas.futebol);
  const lista99 = "odds" in odds ? odds.odds : [];
  const horas = new Map(jogos.map((j) => [j.id, j.hora]));
  const deEV = (o: OportunidadeEV): ItemConfluencia => ({ fixture: o.id, jogo: o.jogo, mercado: o.resultado, chance: o.prob, odd: o.odd, ev: o.ev, hora: horas.get(o.id) ?? "" });
  const cands = candidatos99(jogos, lista99, corrigir);
  const card = (min: number, max: number): ItemConfluencia[] => jogos.flatMap((j) => [...(j.principais ?? []), ...(j.mercados ?? [])]
    .filter((m) => m.prob >= min && m.prob < max).map((m) => ({ fixture: j.id, jogo: `${j.casa} × ${j.fora}`, mercado: m.nome, hora: j.hora, chance: m.prob })));
  const lista = palpitesRepetidos([
    ["Lista EV+", oportunidadesEV(jogos, lista99, corrigir).map(deEV)],
    ["Cotações", [...cotacoesSimples(cands, 1), ...cotacoesDupla(cands, 1).flatMap((d) => d.pernas)].map(deEV)],
    ["Certeiras do dia", fontes.certeiras], ["Odds 1,80–2,20", fontes.oddsAltas], ["Múltipla 3 a 5", fontes.tresACinco],
    ["Card 85%+", card(85, 101)], ["Card 75%+", card(75, 85)],
  ]);
  return lista.flatMap((p) => p.hora && Date.parse(p.hora) > Date.now() && horas.has(p.fixture) && p.chance !== undefined ? [{
    fixture: p.fixture, jogo: p.jogo, mercado: p.mercado, hora: p.hora, chance: p.chance,
    ...(p.odd === undefined ? {} : { odd: p.odd }), ...(p.ev === undefined ? {} : { ev: p.ev }), fontes: p.fontes, lugares: lugaresDe(p.fontes),
  }] : []).slice(0, 80);
}
