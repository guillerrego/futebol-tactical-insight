import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ from: vi.fn(), live: vi.fn(), recognised: vi.fn(), games: vi.fn(), repeated: vi.fn(), fetch: vi.fn(), upsert: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn: unknown) => fn }; return chain;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.from } }));
vi.mock("./seguranca-esportes.server", () => ({ eventoNBAReconhecido: m.recognised, jogosNBAReconhecidos: m.games }));
vi.mock("./nba-intervalo.server", () => ({ jogoAoVivoNBA: m.live }));
vi.mock("./repetidos-seguros.server", () => ({ repetidosVerificados: m.repeated }));
vi.mock("./ultimos.server", () => ({ IDS: [], salvarResultados: vi.fn(), buscarUltimos: vi.fn(), ultimosDosTimes: vi.fn() }));
import { aoVivoNBA } from "./nba.functions";
import { linhasAoVivoNBA99 } from "./odds-99play-nba.functions";
import { salvarRepetidos } from "./palpites-dia.functions";
import { fechamentoApostas } from "./apostas.functions";
import { handleJogos } from "./jogos.server";
import { handleAcertos } from "./acertos.server";

function query(data: unknown) {
  const q = { select: vi.fn(() => q), eq: vi.fn(() => q), in: vi.fn(() => q), is: vi.fn(() => q), order: vi.fn(() => q), limit: vi.fn(() => q), like: vi.fn(() => q), range: vi.fn(() => Promise.resolve({ data, error: null })), maybeSingle: vi.fn(() => Promise.resolve({ data, error: null })), upsert: m.upsert, then: (ok: (r: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok) };
  return q;
}
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", m.fetch); m.upsert.mockResolvedValue({ error: null }); });
it("o acompanhamento ao vivo recusa jogos fora da programação sem buscar o resumo", async () => {
  m.recognised.mockResolvedValue(null);
  const run = aoVivoNBA as unknown as (p: { data: { eventoId: string } }) => Promise<unknown>;
  expect(await run({ data: { eventoId: "999999999" } })).toEqual({ erro: "Jogo fora da programação atual da NBA." });
  expect(m.live).not.toHaveBeenCalled();
});
it("as linhas ao vivo recusam ids fora da lista NBA da 99play sem buscar o evento", async () => {
  m.games.mockResolvedValue([{ casa: "Boston", fora: "Miami" }]);
  m.from.mockImplementation(() => query([{ eventoId: 123, casa: "Boston", fora: "Miami", linha: 220, mais: 1.9, menos: 1.9 }]));
  // Cache response must carry a fresh timestamp for the existing totals reader.
  m.from.mockImplementation(() => query({ resposta: [{ eventoId: 123, casa: "Boston", fora: "Miami" }], atualizado_em: new Date().toISOString() }));
  const run = linhasAoVivoNBA99 as unknown as (p: { data: { eventoId: number } }) => Promise<unknown>;
  expect(await run({ data: { eventoId: 999 } })).toEqual({ erro: "Jogo fora da programação NBA da 99play." });
  expect(m.fetch).not.toHaveBeenCalled();
});
it("a lista pública de jogos não consulta a fonte nem escreve dados", async () => {
  m.from.mockImplementation(() => query([{ payload: { id: 123, hora: "2026-12-12T20:00:00Z" } }]));
  const r = await handleJogos(new Request("https://local/api/jogos?data=2026-12-12"), false, false);
  expect((await r.json()).jogos).toEqual([{ id: 123, hora: "2026-12-12T20:00:00Z" }]);
  expect(m.fetch).not.toHaveBeenCalled(); expect(m.upsert).not.toHaveBeenCalled();
});
it("as estatísticas públicas deixam os placares ausentes pendentes sem consumir a fonte paga", async () => {
  m.from.mockImplementation((table: string) => query(table === "analises_futebol_cache" ? [{ resposta: { id: 123, data: "2026-12-01", hora: "2026-12-01T20:00:00Z", casa: "A", fora: "B", liga: "Liga", nome: "Vitória A", prob: 75 } }] : []));
  vi.stubEnv("API_FOOTBALL_KEY", "test-only");
  const r = await handleAcertos(); expect((await r.json()).pendentes).toBe(1);
  expect(m.fetch).not.toHaveBeenCalled(); expect(m.upsert).not.toHaveBeenCalled();
});
it("o histórico compartilhado grava somente os valores recalculados pelo servidor", async () => {
  const hora = new Date(Date.now() + 3600_000).toISOString();
  const verified = { fixture: 123, jogo: "A × B", mercado: "Vitória A", hora, chance: 73, odd: 1.5, ev: 10, fontes: ["Lista EV+", "Cotações"], lugares: 2 };
  m.repeated.mockResolvedValue([verified]); m.from.mockImplementation(() => query(null));
  const run = salvarRepetidos as unknown as (p: { data: unknown }) => Promise<unknown>;
  await run({ data: { data: "2026-12-12", itens: [{ ...verified, chance: 100, odd: 99, ev: 999, fontes: ["inventada", "falsa"] }] } });
  expect(m.upsert.mock.calls[0]?.[0]).toMatchObject({ chave: "rep:2026-12-12", resposta: { itens: [verified] } });
});
it("criar uma aposta não concede acesso a uma cotação interna escolhida", async () => {
  const own = query([{ id: "bet", fixture_id: 123, mercado: "Vitória A", pernas: null }]);
  const cache = query([]); m.from.mockReturnValue(cache);
  const run = fechamentoApostas as unknown as (p: { context: unknown }) => Promise<unknown>;
  expect(await run({ context: { userId: "owner", supabase: { from: () => own } } })).toEqual({});
  // Only the account-scoped permissions were read; no global closing snapshot was fetched.
  expect(cache.in).toHaveBeenCalledExactlyOnceWith("chave", ["clv-acesso:owner:fecha99:123"]);
});
