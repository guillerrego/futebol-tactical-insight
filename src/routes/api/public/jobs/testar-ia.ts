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
            maxOutputTokens: config.provedor === "gemini" ? 6000 : 1200,
            prompt: "Escreva um texto de cerca de 400 palavras, em português, explicando o que é o mercado de escanteios no futebol.",
            providerOptions: opcoesIA(config) as any,
          });
          return Response.json({ ok: true, modelo: `${config.provedor}:${config.model}`, palavras: r.text.split(/\s+/).length, fim: r.finishReason, uso: r.usage, inicio: r.text.slice(0, 80) });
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
