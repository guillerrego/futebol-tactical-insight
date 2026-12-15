import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { handleJogos } from "@/lib/jogos.server";
import { comPaciencia } from "@/lib/ritmo-api-futebol.server";

export const Route = createFileRoute("/api/public/jobs/atualizar-jogos")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        // Modo paciente: quando o limite por minuto da API-Football acaba, espera o minuto virar em vez de desistir.
        const r = await comPaciencia(() => handleJogos(new Request("http://local/api/jogos"), true));
        const j = (await r.json()) as { jogos?: unknown[]; aviso?: string; erro?: string; error?: string };
        return Response.json({ ok: r.ok, status: r.status, jogos: j.jogos?.length ?? 0, aviso: j.aviso, erro: j.erro ?? j.error });
      },
    },
  },
});
