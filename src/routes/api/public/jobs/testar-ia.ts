import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { configIA, modeloIA, opcoesIA } from "@/lib/ai/config.server";

// Teste rápido da IA (mesma senha do cron): confirma chave, créditos e modelo da OpenAI.
export const Route = createFileRoute("/api/public/jobs/testar-ia")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const config = configIA();
        if (!config) return Response.json({ ok: false, erro: "Nenhuma chave de IA configurada (GEMINI_API_KEY ou OPENAI_API_KEY)" });
        try {
          const r = await generateText({
            model: modeloIA(config),
            maxRetries: 0,
            maxOutputTokens: 200,
            prompt: "Responda apenas: ok",
            providerOptions: opcoesIA(config) as any,
          });
          return Response.json({ ok: true, modelo: `${config.provedor}:${config.model}`, resposta: r.text.slice(0, 50) });
        } catch (e) {
          const err = e as { message?: string; statusCode?: number; responseBody?: string };
          return Response.json({
            ok: false,
            modelo: `${config.provedor}:${config.model}`,
            status: err.statusCode,
            erro: String(err.responseBody ?? err.message ?? e).slice(0, 400),
          });
        }
      },
    },
  },
});
