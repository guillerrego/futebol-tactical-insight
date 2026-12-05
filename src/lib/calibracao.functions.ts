import { createServerFn } from "@tanstack/react-start";
import type { Json } from "@/integrations/supabase/types";
import { calibracao, type TabelasCalibracao } from "./calibracao";

const CHAVE = "calibracao-v1";
const PRAZO_MS = 30 * 60_000;

/**
 * Tabelas de calibração (palpites conferidos por faixa de chance) de jogadores da NBA, totais da NBA e EV+ do
 * futebol. Públicas como o histórico; cache interno de 30 minutos para não recalcular o histórico a cada visita.
 */
export const tabelasCalibracao = createServerFn({ method: "GET" }).handler(() => carregarTabelasCalibracao());

export async function carregarTabelasCalibracao(): Promise<TabelasCalibracao> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", CHAVE).maybeSingle();
  if (c && Date.now() - Date.parse(c.atualizado_em) < PRAZO_MS) return c.resposta as unknown as TabelasCalibracao;
  const vazio: TabelasCalibracao = { nbaJogadores: [], nbaTotais: [], futebol: [] };
  try {
    const [{ historicoJogadoresNBA }, { carregarHistoricoPalpitesNBA }, { handleAcertos }] = await Promise.all([
      import("./nba-jogadores.server"), import("./nba-palpites.functions"), import("./acertos.server"),
    ]);
    const [jog, tot, fut] = await Promise.all([
      historicoJogadoresNBA().catch(() => []),
      carregarHistoricoPalpitesNBA().catch(() => []),
      handleAcertos().then((r) => r.json() as Promise<{ detalhes?: { itens?: { prob: number; ok: boolean }[] }[] }>).catch(() => ({ detalhes: [] })),
    ]);
    const tabelas: TabelasCalibracao = {
      nbaJogadores: calibracao(jog),
      nbaTotais: calibracao(tot),
      futebol: calibracao((fut.detalhes ?? []).flatMap((d) => d.itens ?? [])),
    };
    await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: CHAVE, resposta: tabelas as unknown as Json, atualizado_em: new Date().toISOString() });
    return tabelas;
  } catch {
    return c ? (c.resposta as unknown as TabelasCalibracao) : vazio;
  }
}
