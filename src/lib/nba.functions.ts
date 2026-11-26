import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { JogoNBA, TimeNBA } from "./nba";

// Dados públicos da NBA (placar e estatísticas da temporada). Não usa conta, não traz odds.
export const jogosNBA = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data }): Promise<JogoNBA[]> => {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${data.data.replaceAll("-", "")}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CraqueIA/1.0)", Accept: "application/json" } });
    if (!r.ok) throw new Error("Não foi possível carregar os jogos da NBA.");
    const j = (await r.json()) as { events?: any[] };
    return (j.events ?? []).map((e) => {
      const c = e.competitions?.[0] ?? {};
      const time = (lado: "home" | "away"): TimeNBA => {
        const t = (c.competitors ?? []).find((x: any) => x.homeAway === lado) ?? {};
        const rec = (tipo: string) => (t.records ?? []).find((x: any) => x.type === tipo)?.summary ?? "";
        const media = Number((t.statistics ?? []).find((s: any) => s.name === "avgPoints")?.displayValue ?? 0);
        const st = e.status?.type?.state;
        return { nome: t.team?.displayName ?? "?", logo: t.team?.logo, campanha: rec("total"), campanhaLocal: rec(lado === "home" ? "home" : "road"), mediaPontos: media || 0, ...(st !== "pre" ? { placar: Number(t.score ?? 0) } : {}) };
      };
      return { id: String(e.id), hora: e.date, status: e.status?.type?.shortDetail ?? "", encerrado: !!e.status?.type?.completed, casa: time("home"), fora: time("away") };
    }).sort((a, b) => a.hora.localeCompare(b.hora));
  });
