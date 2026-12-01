import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { JogoNBA } from "./nba";

// Public ESPN data only; historical schedules and injury enrichment are cached server-side.
export const jogosNBA = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data }): Promise<JogoNBA[]> => {
    const { carregarNBA } = await import("./nba.server");
    return carregarNBA(data.data);
  });

/** Mercados de jogadores de um jogo, calculados com as estatísticas da temporada (ESPN). Sem IA. */
export const jogadoresNBA = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({
    eventoId: z.string().regex(/^\d{1,15}$/), hora: z.string().max(40),
    casaId: z.string().regex(/^\d{1,6}$/), casa: z.string().max(80),
    foraId: z.string().regex(/^\d{1,6}$/), fora: z.string().max(80),
  }).parse(d))
  .handler(async ({ data }) => {
    const { mercadosJogadoresDoJogo } = await import("./nba-jogadores.server");
    return mercadosJogadoresDoJogo(data);
  });

/** Histórico público dos mercados de jogadores, conferido com o boxscore final da ESPN. */
export const historicoJogadoresNBA = createServerFn({ method: "GET" }).handler(async () => {
  const { historicoJogadoresNBA: ler } = await import("./nba-jogadores.server");
  return ler();
});
