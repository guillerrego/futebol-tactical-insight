import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { handleJogos } from "@/lib/jogos.server";

export const Route = createFileRoute("/api/public/jobs/atualizar-jogos")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const r = await handleJogos(new Request("http://local/api/jogos"), true);
        const j = (await r.json()) as { jogos?: unknown[] };
        return Response.json({ ok: r.ok, jogos: j.jogos?.length ?? 0 });
      },
    },
  },
});
