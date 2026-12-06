import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Situacao } from "./must-win";

export type SituacoesJogo = Record<number, { casa?: Situacao; fora?: Situacao }>;

/**
 * "Must win" dos jogos de futebol de uma data: pela tabela (reta final de pontos corridos, 1 consulta de
 * classificação por liga a cada 6 horas) e pelo mata-mata (perdeu a ida, sem consulta). Só jogos não encerrados.
 */
export const situacoesDoDia = createServerFn({ method: "GET" })
  .inputValidator(z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .handler(async ({ data }): Promise<SituacoesJogo> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { tabelaDaLiga } = await import("./futebol-especiais.server");
    const { situacaoMataMata, situacaoNaTabela } = await import("./must-win");
    const { data: rows } = await supabaseAdmin.from("previsoes").select("payload").eq("data", data.data);
    type P = { id: number; hora: string; casa: string; fora: string; casaId?: number; foraId?: number; ligaId?: number; temporada?: number; rodada?: string; placar?: string | null; status?: string; confrontos?: { data: string; gc: number; gf: number }[] };
    const jogos = (rows ?? []).map((r) => r.payload as unknown as P).filter((j) => j?.id && !["FT", "AET", "PEN"].includes(j.status ?? ""));
    const out: SituacoesJogo = {};
    const ligas = [...new Map(jogos.filter((j) => j.ligaId && j.temporada).map((j) => [`${j.ligaId}:${j.temporada}`, { liga: j.ligaId!, temporada: j.temporada! }])).values()];
    const tabelas = new Map<string, import("./must-win").LinhaTabela[][]>();
    for (const l of ligas) {
      const t = await tabelaDaLiga(supabaseAdmin, l.liga, l.temporada).catch(() => null);
      if (t?.length) tabelas.set(`${l.liga}:${l.temporada}`, t);
    }
    for (const j of jogos) {
      const s: { casa?: Situacao; fora?: Situacao } = { ...situacaoMataMata(j.rodada, j.hora, j.casa, j.fora, j.confrontos) };
      const grupos = tabelas.get(`${j.ligaId}:${j.temporada}`);
      if (grupos && j.casaId && j.foraId && !s.casa && !s.fora) {
        const grupo = grupos.find((g) => g.some((x) => x.timeId === j.casaId) && g.some((x) => x.timeId === j.foraId));
        if (grupo) {
          const c = situacaoNaTabela(grupo, j.casaId), f = situacaoNaTabela(grupo, j.foraId);
          if (c) s.casa = c;
          if (f) s.fora = f;
        }
      }
      if (s.casa || s.fora) out[j.id] = s;
    }
    return out;
  });
