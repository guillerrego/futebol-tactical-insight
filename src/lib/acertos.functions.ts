import { createServerFn } from "@tanstack/react-start";

/** Public aggregate only: never returns internal analyses or account data. */
export const consultarAcertosIA = createServerFn({ method: "GET" })
  .handler(async () => {
    const { estatisticasDosPalpitesIA } = await import("./acertos.server");
    return estatisticasDosPalpitesIA();
  });
