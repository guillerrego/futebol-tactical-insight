import { expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ from: vi.fn(), odds: vi.fn(), sources: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.from } }));
vi.mock("./odds-99play.functions", () => ({ carregarOdds99: m.odds }));
vi.mock("./palpites-dia.functions", () => ({ carregarConfluenciaFutebol: m.sources }));
vi.mock("./calibracao.functions", () => ({ carregarTabelasCalibracao: async () => ({ futebol: [] }) }));
import { repetidosVerificados } from "./repetidos-seguros.server";

it("reconstrói a chance e as fontes com as previsões e as odds reais do servidor", async () => {
  const data = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const hora = new Date(Date.now() + 3600_000).toISOString();
  const q = { select: () => q, eq: async () => ({ data: [{ hora, payload: { id: 123, casa: "Palmeiras", fora: "Santos", percent: { casa: 80, empate: 10, fora: 10 }, principais: [], mercados: [] } }] }) };
  m.from.mockReturnValue(q);
  m.odds.mockResolvedValue({ odds: [{ eventoId: 456, casa: "Palmeiras", fora: "Santos", um: 1.5, empate: 8, dois: 8, mercados: {} }] });
  m.sources.mockResolvedValue({ certeiras: [], oddsAltas: [], tresACinco: [] });
  const lista = await repetidosVerificados(data);
  expect(lista).toEqual([{ fixture: 123, jogo: "Palmeiras × Santos", mercado: "Vitória Palmeiras", hora, chance: 73, odd: 1.5, ev: 9, fontes: ["Lista EV+", "Cotações"], lugares: 2 }]);
});
it("não calcula nem grava palpites compartilhados em datas arbitrárias", async () => {
  m.from.mockClear();
  expect(await repetidosVerificados("2099-01-01")).toEqual([]);
  expect(m.from).not.toHaveBeenCalled();
});
