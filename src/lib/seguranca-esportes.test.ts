import { beforeEach, describe, expect, it, vi } from "vitest";
import { dataCalendario, dataNBAPermitida, dataResultadoNBA, chaveAcessoCLV } from "./seguranca-esportes";

const mocks = vi.hoisted(() => ({ placar: vi.fn(), from: vi.fn(), claims: vi.fn() }));
vi.mock("./nba-jogadores.server", () => ({ placarNBA: mocks.placar }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from, auth: { getClaims: mocks.claims } } }));
import { validarPalpitesNBA, eventoNBAReconhecido, jogoJogadoresNBAReconhecido, podeAtualizarFonte } from "./seguranca-esportes.server";

beforeEach(() => { vi.clearAllMocks(); });
describe("proteção das consultas esportivas", () => {
  it("recusa datas inexistentes e datas distantes antes de consultar o placar", async () => {
    expect(dataCalendario("2026-02-30")).toBe(false);
    expect(dataNBAPermitida("2099-01-01", Date.parse("2026-12-12"))).toBe(false);
    expect(dataResultadoNBA("2099-01-01", Date.parse("2026-12-12"))).toBe(false);
    expect(dataResultadoNBA("2026-12-11", Date.parse("2026-12-12"))).toBe(true);
    expect(await validarPalpitesNBA([{ id: "401234567", data: "2099-01-01", hora: "2099-01-01T20:00:00Z", jogo: "Inventado" }])).toEqual([]);
    expect(mocks.placar).not.toHaveBeenCalled();
  });
  it("usa somente o horário e os nomes verificados no placar para registrar um palpite", async () => {
    const data = new Date().toISOString().slice(0, 10);
    const hora = new Date(Date.now() + 3600_000).toISOString();
    mocks.placar.mockResolvedValue([{ eventoId: "401234567", hora, iniciado: false, casa: "Boston", fora: "Miami" }]);
    const r = await validarPalpitesNBA([{ id: "401234567", data, hora: "2099-01-01T00:00:00Z", jogo: "Falso" }]);
    expect(r).toEqual([{ id: "401234567", data: new Date(Date.parse(hora) - 3 * 3600_000).toISOString().slice(0, 10), hora, jogo: "Boston × Miami" }]);
  });
  it("não aceita um id de jogo que não está na programação escolhida pelo servidor", async () => {
    mocks.placar.mockResolvedValue([{ eventoId: "401234567" }]);
    expect(await eventoNBAReconhecido("999999999")).toBeNull();
    expect(await eventoNBAReconhecido("401234567")).toEqual({ eventoId: "401234567" });
  });
  it("visitantes e tokens inválidos não habilitam consultas pagas", async () => {
    expect(await podeAtualizarFonte(new Request("https://local/api/jogos"))).toBe(false);
    mocks.claims.mockResolvedValue({ error: new Error("invalid"), data: null });
    expect(await podeAtualizarFonte(new Request("https://local/api/jogos", { headers: { Authorization: "Bearer invalid.test.token" } }))).toBe(false);
    mocks.claims.mockResolvedValue({ error: null, data: { claims: { sub: "owner" } } });
    expect(await podeAtualizarFonte(new Request("https://local/api/jogos", { headers: { Authorization: "Bearer valid.test.token" } }))).toBe(true);
  });
  it("só permite consultar jogadores de jogos futuros com times oficiais válidos", async () => {
    const jogo = { eventoId: "401234567", casaId: "2", foraId: "14", casa: "Boston", fora: "Miami", hora: new Date(Date.now() + 3600_000).toISOString(), iniciado: false };
    mocks.placar.mockResolvedValue([jogo]);
    expect(await jogoJogadoresNBAReconhecido(jogo.eventoId)).toEqual(jogo);
    expect(await jogoJogadoresNBAReconhecido("999999999")).toBeNull();
    for (const alteracao of [{ iniciado: true }, { hora: "2099-inválido" }, { hora: new Date(Date.now() - 3600_000).toISOString() }, { casaId: "9999999" }, { foraId: "2" }]) {
      mocks.placar.mockResolvedValue([{ ...jogo, ...alteracao }]);
      expect(await jogoJogadoresNBAReconhecido(jogo.eventoId)).toBeNull();
    }
  });
  it("o direito de acesso às odds de fechamento pertence à conta", () => {
    expect(chaveAcessoCLV("owner", "fecha99:123")).not.toBe(chaveAcessoCLV("other", "fecha99:123"));
    expect(chaveAcessoCLV("owner", "fecha99:123")).toBe("clv-acesso:owner:fecha99:123");
  });
});
