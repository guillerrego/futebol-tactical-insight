import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { JogoNBA } from "./nba";

// Public ESPN data only; historical schedules and injury enrichment are cached server-side.
export const jogosNBA = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data }): Promise<JogoNBA[]> => {
    const { carregarNBA } = await import("./nba.server");
    return carregarNBA(data.data);
  });
