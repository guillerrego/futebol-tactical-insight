import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Liga o robô do Telegram ao app (setWebhook com o segredo), 16/12/2026. Chamado uma vez pelo agendador/manual. */
export const Route = createFileRoute("/api/public/jobs/telegram-configurar")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const token = process.env["TELEGRAM_BOT_TOKEN"]?.trim();
        if (!token) return Response.json({ ok: false, erro: "Telegram não configurado." }, { status: 400 });
        const { segredoWebhook } = await import("../telegram");
        const url = `${new URL(request.url).origin}/api/public/telegram`;
        const r = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, secret_token: await segredoWebhook(), allowed_updates: ["message"], max_connections: 5, drop_pending_updates: true }), signal: AbortSignal.timeout(15_000) });
        const j = await r.json().catch(() => ({})) as { ok?: boolean; description?: string };
        return Response.json({ ok: !!j.ok, url, resposta: j.description ?? null });
      },
    },
  },
});
