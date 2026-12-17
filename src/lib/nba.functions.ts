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
    const { jogoJogadoresNBAReconhecido } = await import("./seguranca-esportes.server");
    const jogo = await jogoJogadoresNBAReconhecido(data.eventoId);
    if (!jogo) return { erro: "Jogo fora da programação atual da NBA ou já iniciado." };
    const { mercadosJogadoresDoJogo } = await import("./nba-jogadores.server");
    return mercadosJogadoresDoJogo(jogo);
  });

/** Histórico público dos mercados de jogadores, conferido com o boxscore final da ESPN. */
export const historicoJogadoresNBA = createServerFn({ method: "GET" }).handler(async () => {
  const { historicoJogadoresNBA: ler } = await import("./nba-jogadores.server");
  return ler();
});

/** Múltipla do dia (3–4 pernas de jogadores com 80% ou mais, uma por jogo). A primeira montada no dia fica guardada. */
export const multiplaNBA = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), somenteGuardada: z.boolean().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { multiplaDoDia } = await import("./nba-jogadores.server");
    return multiplaDoDia(data.data, data.somenteGuardada === true);
  });

/** Histórico público das múltiplas do dia. */
export const historicoMultiplasNBA = createServerFn({ method: "GET" }).handler(async () => {
  const { historicoMultiplasNBA: ler } = await import("./nba-jogadores.server");
  return ler();
});

/** Histórico da "Forma no último jogo": palpites guardados antes de cada jogo e conferidos com o boxscore final. */
export const historicoFormaNBA = createServerFn({ method: "GET" }).handler(async () => {
  const { historicoJogadoresNBA: ler } = await import("./nba-jogadores.server");
  return ler("nba-forma:");
});

/** Histórico da "Múltipla odd ~50" (a primeira guardada de cada dia), conferida com os boxscores finais. */
export const historicoOdd50NBA = createServerFn({ method: "GET" }).handler(async () => {
  const { historicoMultiplasNBA: ler } = await import("./nba-jogadores.server");
  return ler("nba-odd50:");
});

/** Destaques dos jogadores de um jogo: minutos, volta de lesão/ausência, adversário e o mercado em que cada um mais se destaca. */
export const destaquesJogadoresNBA = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({
    eventoId: z.string().regex(/^\d{1,15}$/), hora: z.string().max(40),
    casaId: z.string().regex(/^\d{1,6}$/), casa: z.string().max(80),
    foraId: z.string().regex(/^\d{1,6}$/), fora: z.string().max(80),
  }).parse(d))
  .handler(async ({ data }) => {
    const { jogoJogadoresNBAReconhecido } = await import("./seguranca-esportes.server");
    const jogo = await jogoJogadoresNBAReconhecido(data.eventoId);
    if (!jogo) return { erro: "Jogo fora da programação atual da NBA ou já iniciado." };
    const { dadosJogoNBA } = await import("./nba-jogadores.server");
    const { destaquesDoJogoNBA } = await import("./nba-destaques");
    const { r, d } = await dadosJogoNBA(jogo);
    if ("erro" in r) return { erro: r.erro };
    if (!d) return { erro: "Não foi possível calcular os destaques agora." };
    return { destaques: destaquesDoJogoNBA(r.mercados, d) };
  });

/** Jogo ao vivo da ESPN (placar, quartos, posses e aproveitamento), lido no máximo a cada 30 segundos. */
export const aoVivoNBA = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ eventoId: z.string().regex(/^\d{1,15}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { eventoNBAReconhecido } = await import("./seguranca-esportes.server");
    if (!await eventoNBAReconhecido(data.eventoId)) return { erro: "Jogo fora da programação atual da NBA." };
    const { jogoAoVivoNBA } = await import("./nba-intervalo.server");
    const r = await jogoAoVivoNBA(data.eventoId);
    return r ?? { erro: "Não foi possível ler o jogo ao vivo na ESPN agora." };
  });

/** Múltipla odd ~50: principais jogadores, linha = o que fizeram no último jogo, odds altas. A primeira do dia fica guardada. */
export const multiplaOdd50NBA = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), somenteGuardada: z.boolean().optional() }).parse(d))
  .handler(async ({ data }) => {
    const { multiplaOdd50 } = await import("./nba-jogadores.server");
    return multiplaOdd50(data.data, data.somenteGuardada === true);
  });

/** NBA: para cada principal jogador, o mercado em que mais se destacou nos últimos N jogos (com chance de bater hoje). */
export const destaquesDoisJogosNBA = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), n: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5), z.literal(10)]).optional() }).parse(d))
  .handler(async ({ data }) => {
    const { destaquesDoisJogos } = await import("./nba-jogadores.server");
    return destaquesDoisJogos(data.data, data.n ?? 1);
  });

/** NBA "⭐ Nota dos jogadores": nota da partida (Game Score) de cada jogador dos jogos do dia. */
export const notasJogadoresNBA = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { notasDoDiaNBA } = await import("./nba-jogadores.server");
    return notasDoDiaNBA(data.data);
  });

/** Aba "Pontuação": menor e maior pontuação de cada time na temporada. */
export const pontuacaoTimesNBA = createServerFn({ method: "GET" }).handler(async () => {
  const { pontuacaoTimesNBA: ler } = await import("./nba.server");
  return ler();
});

/** Gráfico dos últimos 10 jogos de vários jogadores (múltiplas, odd ~50, destaques), 17/12/2026. */
export const graficosJogadoresNBA = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ itens: z.array(z.object({
    eventoId: z.string().regex(/^\d{1,15}$/), hora: z.string().max(40),
    casaId: z.string().regex(/^\d{1,6}$/), casa: z.string().max(80),
    foraId: z.string().regex(/^\d{1,6}$/), fora: z.string().max(80),
    jogadorId: z.string().regex(/^\d{1,15}$/), estat: z.enum(["pts", "reb", "ast", "tres", "pr", "pa", "ra", "pra"]),
  })).max(120) }).parse(d))
  .handler(async ({ data }) => {
    const { graficosJogadoresNBA } = await import("./nba-jogadores.server");
    return graficosJogadoresNBA(data.itens);
  });
