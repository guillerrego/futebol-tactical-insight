import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Odd de fechamento automática (pedido do usuário em 14/12/2026): chamada pelo agendador do banco a cada 10 minutos.
 * Lê de novo as odds da 99play dos jogos que começam nos próximos 15 minutos (futebol pelas `previsoes`, NBA pelo
 * placar da ESPN). Cada leitura sobrescreve `fecha99:{fixture}` / `fecha99-nba:{espnId}`, então a última antes do
 * início fica como fechamento (CLV), sem depender de alguém abrir o app.
 */
const JANELA_MS = 15 * 60_000;

export const Route = createFileRoute("/api/public/jobs/fechamento-odds")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const agora = Date.now();
        const ate = new Date(agora + JANELA_MS).toISOString();
        const out: { futebol: number; nba: number; erros: string[] } = { futebol: 0, nba: 0, erros: [] };

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: prev } = await supabaseAdmin.from("previsoes").select("fixture_id, casa, fora, hora, payload")
          .gt("hora", new Date(agora).toISOString()).lte("hora", ate);
        const jogos = (prev ?? []).filter((p) => !(p.payload as { placar?: string | null } | null)?.placar)
          .map((p) => ({ casa: p.casa, fora: p.fora, fixture: Number(p.fixture_id) }));
        if (jogos.length) {
          const { carregarOdds99 } = await import("@/lib/odds-99play.functions");
          const r = await carregarOdds99({ jogos, forcar: true }).catch((e: unknown) => ({ erro: String(e) }));
          if ("erro" in r) out.erros.push(`futebol: ${r.erro}`); else out.futebol = jogos.length;
        }

        const { placarNBA } = await import("@/lib/nba-jogadores.server");
        const hoje = agora - 3 * 3600_000;
        const datas = [0, 1].map((d) => new Date(hoje + d * 86_400_000).toISOString().slice(0, 10));
        const nba = (await Promise.all(datas.map((d) => placarNBA(d).catch(() => [])))).flat()
          .filter((j) => !j.iniciado && Date.parse(j.hora) > agora && Date.parse(j.hora) <= agora + JANELA_MS);
        if (nba.length) {
          const { carregarTotaisNBA99 } = await import("@/lib/odds-99play-nba.functions");
          const r = await carregarTotaisNBA99(true).catch((e: unknown) => ({ erro: String(e) }));
          if ("erro" in r) out.erros.push(`nba: ${r.erro}`); else out.nba = nba.length;
        }
        return Response.json({ ok: !out.erros.length, ...out });
      },
    },
  },
});
