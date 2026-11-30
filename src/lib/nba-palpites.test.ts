import { describe, expect, it } from "vitest";
import { acertouTotalNBA, chavePalpiteNBA, conferirPalpiteNBA, resumoPorPeriodo, type PalpiteNBAConferido } from "./nba-palpites";

const p = (data: string, ok?: boolean): PalpiteNBAConferido => ({ id: data + ok, data, hora: "", eventoId: 1, jogo: "", resultado: "Mais de 210.5 pontos", linha: 210.5, prob: 75, odd: 1.9, ...(ok === undefined ? {} : { ok }) });

describe("palpites NBA", () => {
  it("confere mais/menos pela soma dos pontos", () => {
    expect(acertouTotalNBA({ resultado: "Mais de 210.5 pontos", linha: 210.5 }, 211)).toBe(true);
    expect(acertouTotalNBA({ resultado: "Mais de 210.5 pontos", linha: 210.5 }, 210)).toBe(false);
    expect(acertouTotalNBA({ resultado: "Menos de 210.5 pontos", linha: 210.5 }, 200)).toBe(true);
  });
  it("calcula taxa por período e ignora pendentes", () => {
    const r = resumoPorPeriodo([p("2026-11-29", true), p("2026-11-25", false), p("2026-11-10", true), p("2026-11-29")], "2026-11-29");
    expect(r.map((x) => [x.palpites, x.acertos, x.taxa])).toEqual([[2, 1, 50], [3, 2, 67], [3, 2, 67]]);
  });
  it("separa cada variação por jogo, linha e sentido sem mudar a chave principal", () => {
    const principal = p("2026-11-30");
    const variacao = { ...principal, tipo: "variacao" as const };
    expect(chavePalpiteNBA(principal)).toBe(`nba-palpite:${principal.id}`);
    expect(new Set([chavePalpiteNBA(principal), chavePalpiteNBA(variacao), chavePalpiteNBA({ ...variacao, linha: 211 }), chavePalpiteNBA({ ...variacao, resultado: "Menos de 210.5 pontos" })]).size).toBe(4);
    expect(chavePalpiteNBA({ ...variacao, prob: 90 })).toBe(chavePalpiteNBA(variacao));
  });
  it("confere variações e exclui igualdade da taxa e dos pendentes", () => {
    const variacao = { ...p("2026-11-30"), tipo: "variacao" as const, linha: 210 };
    const push = conferirPalpiteNBA(variacao, 210);
    expect(push.devolucao).toBe(true);
    expect(push.ok).toBeUndefined();
    const r = resumoPorPeriodo([push, conferirPalpiteNBA(variacao, 211), conferirPalpiteNBA({ ...variacao, linha: 212 }, 211), variacao], "2026-11-30")[0];
    expect(r).toMatchObject({ palpites: 2, acertos: 1, taxa: 50, devolucoes: 1, pendentes: 1, jogos: 1 });
  });
});
