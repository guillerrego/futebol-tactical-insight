import { describe, expect, it } from "vitest";
import { acertouTotalNBA, resumoPorPeriodo, type PalpiteNBAConferido } from "./nba-palpites";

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
});
