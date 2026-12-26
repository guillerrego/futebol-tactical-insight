import { describe, expect, test } from "bun:test";
import { diferencasPanorama, textoMudancas, type PanGuardado } from "./panorama-mudancas";

const base: PanGuardado = { jogo: "A × B", hora: "2026-12-26T19:00:00Z", geradoEm: "2026-12-26T11:00:00Z",
  palpites: [{ mercado: "Mais de 1.5 gols", chance: 80 }, { mercado: "Ambas marcam", chance: 60 }], desfalques: { casa: [{ nome: "Fulano" }], fora: [] } };

describe("mudanças do panorama", () => {
  test("igual: nada", () => {
    expect(diferencasPanorama(base, { ...base, geradoEm: "x", palpites: [{ mercado: "Mais de 1.5 gols", chance: 83 }, { mercado: "Ambas marcam", chance: 58 }] }).algo).toBe(false);
  });
  test("entrou, saiu, mudou e desfalques", () => {
    const depois: PanGuardado = { ...base, geradoEm: "2026-12-26T18:10:00Z", palpites: [{ mercado: "Mais de 1.5 gols", chance: 72 }, { mercado: "Vitória A", chance: 55, odd: 1.9 }],
      desfalques: { casa: [], fora: ["Beltrano"] } };
    const d = diferencasPanorama(base, depois);
    expect(d.entrou.map((x) => x.mercado)).toEqual(["Vitória A"]);
    expect(d.saiu.map((x) => x.mercado)).toEqual(["Ambas marcam"]);
    expect(d.mudou).toEqual([{ mercado: "Mais de 1.5 gols", de: 80, para: 72 }]);
    expect(d.novosDesfalques).toEqual([{ lado: "fora", nome: "Beltrano" }]);
    expect(d.voltaram).toEqual([{ lado: "casa", nome: "Fulano" }]);
    const t = textoMudancas(base, depois, d, "https://x");
    expect(t).toContain("Panorama mudou");
    expect(t).toContain("➕ Entrou: Vitória A (55% · odd 1,90)");
    expect(t).toContain("Desfalque novo (B): Beltrano");
  });
  test("panorama antigo sem desfalques não acusa desfalque", () => {
    const { desfalques: _d, ...antigo } = base;
    expect(diferencasPanorama(antigo, base).novosDesfalques).toEqual([]);
  });
});
