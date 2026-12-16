import { describe, expect, it } from "bun:test";
import { linhaMultipla, linhaPerna, montarMensagem } from "./avisos";
describe("avisos no Telegram", () => {
  it("formata palpite com link da 99play e escapa HTML", () => {
    const l = linhaPerna({ esporte: "futebol", jogo: "A & B", hora: "2026-12-16T19:30:00Z", mercado: "Mais de 1.5 gols", chance: 82.4, odd: 1.3, evento99: 123 });
    expect(l).toContain("A &amp; B"); expect(l).toContain("1,30"); expect(l).toContain("82,4%"); expect(l).toContain("event/123");
  });
  it("divide mensagens longas", () => {
    const p = { esporte: "nba" as const, jogo: "X @ Y", hora: "2026-12-17T01:00:00Z", mercado: "Menos de 220.5 pontos", chance: 60, odd: 1.9 };
    const partes = montarMensagem("T", Array.from({ length: 30 }, (_, i) => ({ titulo: `B${i}`, linhas: [linhaMultipla("M", [p, p, p], 6.8, 20)] })), "fim");
    expect(partes.length).toBeGreaterThan(1); expect(partes.every((x) => x.length <= 4096)).toBe(true);
  });
});

import { familiaMercado } from "./avisos";
describe("família do mercado", () => {
  it("junta linhas e lados do mesmo mercado", () => {
    expect(familiaMercado("Escanteios: Menos de 10.5")).toBe(familiaMercado("Escanteios: Mais de 12.5"));
    expect(familiaMercado("Mais de 1.5 gols")).toBe(familiaMercado("Menos de 3.5 gols"));
    expect(familiaMercado("Mais de 1.5 gols")).not.toBe(familiaMercado("Escanteios: Mais de 1.5"));
    expect(familiaMercado("Handicap Miami Heat -5.5")).toBe(familiaMercado("Handicap Miami Heat +3.5"));
  });
});
