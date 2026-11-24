import { describe, expect, it } from "vitest";
import {
  INTERVALO_APOSTAS_MS,
  INTERVALO_ESTATISTICAS_MS,
  INTERVALO_JOGOS_MS,
  intervaloDe,
  opcoesDeAtualizacao,
} from "./atualizacao";

describe("renovação automática das listas", () => {
  it("renova apostas e jogos a cada 30 segundos", () => {
    expect(INTERVALO_APOSTAS_MS).toBe(30_000);
    expect(INTERVALO_JOGOS_MS).toBe(30_000);
  });

  it("renova as estatísticas dos palpites a cada 5 minutos", () => {
    expect(INTERVALO_ESTATISTICAS_MS).toBe(300_000);
  });

  it("não renova em segundo plano e sempre ao voltar para a aba", () => {
    expect(opcoesDeAtualizacao.refetchIntervalInBackground).toBe(false);
    expect(opcoesDeAtualizacao.refetchOnWindowFocus).toBe("always");
    expect(opcoesDeAtualizacao.refetchOnReconnect).toBe("always");
  });

  it("só renova a lista de jogos quando ela veio do banco", () => {
    expect(intervaloDe({ salvo: true })).toBe(30_000);
    expect(intervaloDe({ salvo: false })).toBe(false);
    expect(intervaloDe({})).toBe(false);
    expect(intervaloDe(null)).toBe(false);
    expect(intervaloDe(undefined)).toBe(false);
  });
});
