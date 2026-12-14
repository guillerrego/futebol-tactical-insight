import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { configIA } from "@/lib/ai/config.server";
import { createTextCall } from "@/lib/ai/responses.server";

// Teste rápido da IA (mesma senha do cron): confirma chave, créditos e modelo da OpenAI.
export const Route = createFileRoute("/api/public/jobs/testar-ia")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const config = configIA();
        if (!config) return Response.json({ ok: false, erro: "OPENAI_API_KEY não configurada" });
        try {
          const r = createTextCall(request, config, [{ role: "user", content: "Responda apenas: ok" }], "Responda em uma palavra.");
          const texto = await r.text;
          return Response.json({ ok: true, modelo: config.model, resposta: texto.slice(0, 50) });
        } catch (e) {
          return Response.json({ ok: false, modelo: config.model, erro: String((e as Error)?.message ?? e).slice(0, 300) });
        }
      },
    },
  },
});
