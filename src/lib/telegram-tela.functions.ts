import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { PalpiteDiaConferido } from "./palpites-dia.functions";
import type { Ultimos } from "./ultimos";
import type { JogoEspecialFut } from "./palitos-futebol";

/**
 * Página "📲 Enviados no Telegram" (16/12/2026, pedido do usuário): os palpites mandados ao Telegram numa data
 * (`tg:{data}:manha|noite`), conferidos, com os dados dos gráficos de palitos de cada perna — futebol: últimos 10 jogos
 * de cada time (placar) e, para 1º/2º tempo, escanteios e cartões, o detalhe dos jogos; NBA: pontos dos últimos jogos
 * de cada time (ESPN).
 */
export type TimeNBAGrafico = { nome: string; historico: { partidas: { feitos: number; sofridos: number; hora: string; adversario: string }[] } };
export type EnviadosTelegramDia = {
  enviados: { turno: string; bloco: string; palpite: PalpiteDiaConferido }[];
  futebol: Record<number, { casa: string; fora: string; ultimosCasa?: Ultimos; ultimosFora?: Ultimos; especiais?: { casa: JogoEspecialFut[]; fora: JogoEspecialFut[] } }>;
  nba: Record<string, { casa: TimeNBAGrafico; fora: TimeNBAGrafico }>;
};

export async function enviadosTelegramDiaInterno(data: string): Promise<EnviadosTelegramDia> {
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { conferir } = await import("./palpites-dia.functions");
  const { data: rows } = await admin.from("analises_futebol_cache").select("chave, resposta").in("chave", [`tg:${data}:manha`, `tg:${data}:noite`, `tg:${data}:teste`]);
  const enviados: EnviadosTelegramDia["enviados"] = [];
  for (const r of (rows ?? []).sort((a, b) => a.chave.localeCompare(b.chave))) {
    const lista = (r.resposta as { enviados?: { bloco: string; palpite: import("./palpites-dia").PalpiteDia }[] } | null)?.enviados ?? [];
    if (!lista.length) continue;
    const conf = await conferir(lista.map((e) => e.palpite), admin);
    conf.forEach((p, i) => enviados.push({ turno: r.chave.split(":")[2]!, bloco: lista[i]!.bloco, palpite: p }));
  }
  const pernas = enviados.flatMap((e) => e.palpite.pernas);
  // Futebol: placar dos últimos 10 jogos de cada time; 1º/2º tempo, escanteios e cartões pelo detalhe dos jogos.
  const futebol: EnviadosTelegramDia["futebol"] = {};
  const fids = [...new Set(pernas.filter((x) => x.esporte === "futebol").map((x) => x.fixture))];
  if (fids.length) {
    const { data: prev } = await admin.from("previsoes").select("fixture_id, payload").in("fixture_id", fids);
    const jogos = (prev ?? []).flatMap((p) => { const pl = p.payload as { casa?: string; fora?: string; casaId?: number; foraId?: number } | null; return pl?.casa && pl.fora ? [{ id: p.fixture_id, ...pl }] : []; });
    const { ultimosDosTimes } = await import("./ultimos.server");
    const u = await ultimosDosTimes(admin, [...new Set(jogos.flatMap((j) => (j.casaId && j.foraId ? [j.casaId, j.foraId] : [])))]).catch(() => ({})) as Record<number, Ultimos>;
    const comEspecial = [...new Set(pernas.filter((x) => x.esporte === "futebol" && /^(1º tempo|2º tempo|Escanteios|Cartões)/.test(x.mercado)).map((x) => x.fixture))].slice(0, 12);
    const { palitosEspeciaisInterno } = await import("./palitos-especiais.functions");
    const esp = comEspecial.length ? await palitosEspeciaisInterno(comEspecial).catch(() => ({})) as Awaited<ReturnType<typeof palitosEspeciaisInterno>> : {};
    for (const j of jogos) {
      const e = esp[j.id];
      futebol[j.id] = { casa: j.casa!, fora: j.fora!, ...(j.casaId && u[j.casaId] ? { ultimosCasa: u[j.casaId] } : {}), ...(j.foraId && u[j.foraId] ? { ultimosFora: u[j.foraId] } : {}), ...(e ? { especiais: { casa: e.casa, fora: e.fora } } : {}) };
    }
  }
  // NBA: placar da ESPN da data (e do dia seguinte, jogos depois da meia-noite) com o histórico de cada time.
  const nba: EnviadosTelegramDia["nba"] = {};
  const nids = new Set(pernas.filter((x) => x.esporte === "nba").map((x) => String(x.fixture)));
  if (nids.size) {
    const { carregarNBA } = await import("./nba.server");
    const prox = new Date(Date.parse(`${data}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    for (const d of [data, prox]) {
      for (const j of await carregarNBA(d).catch(() => [])) {
        if (!nids.has(j.id) || nba[j.id]) continue;
        const t = (x: typeof j.casa): TimeNBAGrafico => ({ nome: x.nome, historico: { partidas: (x.historico?.partidas ?? []).slice(0, 10).map((p) => ({ feitos: p.feitos, sofridos: p.sofridos, hora: p.hora, adversario: p.adversario })) } });
        nba[j.id] = { casa: t(j.casa), fora: t(j.fora) };
      }
    }
  }
  return { enviados, futebol, nba };
}

export const enviadosTelegramDia = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .handler(({ data }) => enviadosTelegramDiaInterno(data.data));
