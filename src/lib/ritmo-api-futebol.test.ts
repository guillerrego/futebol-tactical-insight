import { describe, expect, it } from "vitest";

describe("ritmo da API-Football", () => {
  it("pausa quando restam 0 consultas e quem está com o app aberto não fica esperando", async () => {
    process.env["API_FOOTBALL_KEY"] = "x";
    const chamadas: string[] = [];
    globalThis.fetch = (async (url: string) => {
      chamadas.push(url);
      return new Response(JSON.stringify({ response: [], errors: [] }), { headers: { "x-ratelimit-limit": "300", "x-ratelimit-remaining": "0" } });
    }) as unknown as typeof fetch;
    const { consultarApiFutebol, LimitePorMinuto } = await import("./ritmo-api-futebol.server");
    const r = await consultarApiFutebol("status");
    expect(r.status).toBe(200);
    const inicio = Date.now();
    await expect(consultarApiFutebol("status")).rejects.toBeInstanceOf(LimitePorMinuto);
    expect(Date.now() - inicio).toBeLessThan(1000);
    expect(chamadas).toHaveLength(1);
  });
});
