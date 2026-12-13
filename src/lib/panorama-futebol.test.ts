import { describe, expect, it } from "vitest";
import { palpitesDoPanorama } from "./panorama-futebol";

describe("palpites do panorama", () => {
  const mercados = [{ nome: "Mais de 1.5 gols", prob: 81.2 }, { nome: "Flamengo: Mais de 1.5 gols", prob: 64 }, { nome: "Flamengo ou empate", prob: 77 }, { nome: "Ambos marcam", prob: 55 }];
  it("acha os nomes só na seção de palpites, na ordem do texto", () => {
    const t = "## Resumo\nAmbos marcam é possível.\n## Palpites mais coerentes\n- **Flamengo ou empate** (77%)\n- Flamengo: Mais de 1,5 gols (64%)\n- Mais de 1.5 gols — 81%\n";
    expect(palpitesDoPanorama(t, mercados)).toEqual([
      { mercado: "Flamengo ou empate", chance: 77 }, { mercado: "Flamengo: Mais de 1.5 gols", chance: 64 }, { mercado: "Mais de 1.5 gols", chance: 81.2 }]);
  });
  it("sem a seção, nada", () => { expect(palpitesDoPanorama("## Resumo\nMais de 1.5 gols", mercados)).toEqual([]); });
});
