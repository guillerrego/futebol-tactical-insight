import { createFileRoute } from "@tanstack/react-router";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { configIA } from "@/lib/ai/config.server";

// Teste rápido da IA (mesma senha do cron): confirma chave, créditos e modelo da OpenAI.
export const Route = createFileRoute("/api/public/jobs/testar-ia")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const config = configIA();
        if (!config) return Response.json({ ok: false, erro: "OPENAI_API_KEY não configurada" });
        const provider = createOpenAI({
          baseURL: `${config.baseURL.replace(/\/+$/, "").replace(/\/v1$/, "")}/v1`,
          apiKey: config.apiKey,
        });
        try {
          const r = await generateText({
            model: provider.responses(config.model),
            maxRetries: 0,
            maxOutputTokens: 200,
            prompt: "Responda apenas: ok",
            providerOptions: { openai: { store: false } },
          });
          return Response.json({ ok: true, modelo: config.model, resposta: r.text.slice(0, 50) });
        } catch (e) {
          const err = e as { message?: string; statusCode?: number; responseBody?: string };
          return Response.json({
            ok: false,
            modelo: config.model,
            status: err.statusCode,
            erro: String(err.responseBody ?? err.message ?? e).slice(0, 400),
          });
        }
      },
    },
  },
});
