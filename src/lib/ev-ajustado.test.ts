import { describe, it, expect } from "vitest";
import { chanceAjustada, oportunidadesEV } from "./odds-99play";
const jogo = (prob: number) => ({ id: 1, casa: "Marseille", fora: "Levski Sofia", placar: null, percent: { casa: 0, empate: 0, fora: 0 }, mercados: [{ nome: "Mais de 1.5 gols", prob }] }) as any;
const odd = (v: number) => [{ casa: "Marseille", fora: "Levski Sofia", um: 0, empate: 0, dois: 0, mercados: { "Mais de 1.5 gols": v } }] as any;
describe("EV ajustado", () => {
  it("mistura 60% app e 40% casa", () => expect(chanceAjustada(90, 1.25)).toBe(84));
  it("descarta quando app e casa diferem mais de 20 pontos", () => expect(oportunidadesEV([jogo(90)], odd(2.63))).toHaveLength(0));
  it("mantém EV+ quando as chances são próximas", () => expect(oportunidadesEV([jogo(90)], odd(1.3))[0]?.prob).toBe(83));
});
