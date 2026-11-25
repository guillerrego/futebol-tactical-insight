import { afterEach, describe, expect, it, vi } from "vitest";
import { enriquecerPartida } from "./contexto-futebol.server";
import type { DadosAnalise } from "./analise-futebol";

const jogo: DadosAnalise = { casa: "A", fora: "B", hora: "2026-11-25T23:00:00Z", status: "NS", mercados: [] };
function cacheFake(resposta: unknown = null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: resposta });
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const cache = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }), upsert }) };
  return { cache: cache as unknown as Parameters<typeof enriquecerPartida>[2], upsert };
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });
describe("dados complementares", () => {
  it("busca temporada, formações e desfalques sem repetir o jogador", async () => {
    vi.stubEnv("API_FOOTBALL_KEY", "test-key");
    const fetch = vi.fn(async (url: string) => {
      const response = url.includes("fixtures?") ? [{ fixture: { date: jogo.hora, status: { short: "NS" } }, league: { id: 2, season: 2026 }, teams: { home: { id: 1 }, away: { id: 2 } } }]
        : url.includes("injuries?") ? [1, 1].map(() => ({ team: { id: 1 }, player: { name: "Atleta A", reason: "Lesão" } }))
        : { fixtures: { played: { home: 10, away: 10 } }, goals: { for: { average: { home: "2", away: "1" } }, against: { average: { home: "1", away: "1" } } }, lineups: [{ formation: "4-3-3", played: 10 }] };
      return Response.json({ response, errors: [] });
    });
    vi.stubGlobal("fetch", fetch);
    const fake = cacheFake();
    const r = await enriquecerPartida(1, jogo, fake.cache);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(r.desfalques?.casa).toEqual([{ nome: "Atleta A", motivo: "Lesão" }]);
    expect(r.contextoEstatistico).toMatchObject({ casa: { formacoes: [{ formation: "4-3-3", played: 10 }] } });
    expect(r.lc).toBe(1.5);
    expect(fake.upsert).toHaveBeenCalledTimes(1);
  });
  it("reutiliza dados com menos de uma hora sem consultar a fonte", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-25T22:00:00Z"));
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const fake = cacheFake({ atualizado_em: "2026-11-25T21:30:00Z", resposta: { status: "NS", hora: jogo.hora, dadosColetadosEm: "2026-11-25T21:30:00Z", contextoEstatistico: null, desfalques: { casa: [], fora: [] } } });
    const r = await enriquecerPartida(1, jogo, fake.cache);
    expect(r.dadosColetadosEm).toBe("2026-11-25T21:30:00Z");
    expect(fetch).not.toHaveBeenCalled();
  });
});