import { describe, expect, it } from "vitest";
import { arquivosAssets, versaoNova } from "./versao-app";

describe("versão do app", () => {
  it("lê os arquivos com hash e detecta troca", () => {
    const velho = arquivosAssets('<link rel="stylesheet" href="/assets/styles-abc.css"><script type="module" src="/assets/index-111.js"></script>');
    const novo = arquivosAssets('<link rel="stylesheet" href="/assets/styles-def.css"><script type="module" src="/assets/index-222.js"></script>');
    expect(velho).toEqual(["/assets/index-111.js", "/assets/styles-abc.css"]);
    expect(versaoNova(velho, novo)).toBe(true);
    expect(versaoNova(velho, velho)).toBe(false);
    expect(versaoNova([], novo)).toBe(false);
  });
});
