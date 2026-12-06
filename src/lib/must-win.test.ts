import { describe, expect, it } from "vitest";
import { rodadasRestantes, situacaoMataMata, situacaoNaTabela, type LinhaTabela } from "./must-win";

// Liga de 20 times (38 rodadas), 35 jogos feitos: faltam 3. Z4 = 17º a 20º.
const tabela = (pts: number[]): LinhaTabela[] => pts.map((p, i) => ({ timeId: i + 1, time: `T${i + 1}`, pos: i + 1, pts: p, jogos: 35,
  desc: i === 0 ? "Promotion - Copa Libertadores" : i < 4 ? "Promotion - Copa Libertadores" : i >= 16 ? "Relegation - Serie B" : null }));
const pts = [70, 66, 64, 60, 59, 55, 52, 50, 49, 48, 47, 46, 45, 44, 43, 42, 38, 36, 30, 25];

describe("must win", () => {
  it("rodadas que faltam", () => {
    expect(rodadasRestantes(tabela(pts), 35)).toBe(3);
  });
  it("precisa vencer: empate tira a chance de escapar", () => {
    // T18 com 36 e o 16º com 42: empatando ainda chega a 36+1+6 = 43 → não é obrigatório vencer.
    expect(situacaoNaTabela(tabela(pts), 18)?.nivel).not.toBe("must");
    const t2 = tabela(pts.map((p, i) => (i === 16 ? 34 : p)));
    // T17 com 34: empate → 34+1+6 = 41 < 42 e vencendo 34+9 = 43 ≥ 42 → must
    const s = situacaoNaTabela(t2, 17)!;
    expect(s.nivel).toBe("must");
    expect(s.texto).toContain("escapar do rebaixamento");
  });
  it("pressão perto da zona e time sem objetivo", () => {
    const t = tabela(pts.map((p, i) => (i === 15 ? 40 : p)));
    expect(situacaoNaTabela(t, 16)).toEqual({ nivel: "pressao", texto: "T16 foge do rebaixamento (faltam 3 rodadas, 2 pontos acima da zona)" });
    // T10 (48): não alcança a 4ª vaga (60 > 57) e o 17º (38) não chega a 48 → sem objetivo
    expect(situacaoNaTabela(tabela(pts), 10)?.nivel).toBe("sem-objetivo");
    // Longe da reta final: nada
    expect(situacaoNaTabela(tabela(pts).map((x) => ({ ...x, jogos: 20 })), 17)).toBeNull();
  });
  it("mata-mata: quem perdeu a ida precisa reverter", () => {
    const s = situacaoMataMata("Quarter-finals", "2026-12-10T20:00:00Z", "Flamengo", "Palmeiras", [{ data: "2026-12-03T20:00:00Z", gc: 0, gf: 2 }]);
    expect(s.casa?.nivel).toBe("must");
    expect(s.casa?.texto).toContain("perdeu a ida por 2×0");
    expect(situacaoMataMata("Regular Season - 30", "2026-12-10T20:00:00Z", "A", "B", [{ data: "2026-12-03T20:00:00Z", gc: 0, gf: 2 }])).toEqual({});
    expect(situacaoMataMata("Final", "2026-12-10T20:00:00Z", "A", "B", [{ data: "2026-10-03T20:00:00Z", gc: 0, gf: 2 }])).toEqual({});
  });
});
