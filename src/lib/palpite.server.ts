import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";
import { estatisticas } from "./futebol.server";

const RUN = "X-Lovable-AIG-Run-ID";

export async function handlePalpite(request: Request) {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) return new Response("IA não configurada.", { status: 401 });
  const body = (await request.json().catch(() => null)) as
    | { casa?: string; fora?: string; contexto?: string; liga?: string; temporada?: number }
    | null;
  const casa = body?.casa?.trim().slice(0, 80);
  const fora = body?.fora?.trim().slice(0, 80);
  if (!casa || !fora) return new Response("Informe os dois times.", { status: 400 });
  const contexto = body?.contexto?.trim().slice(0, 600) ?? "";

  const stats = body?.liga
    ? await estatisticas(body.liga, Number(body.temporada) || 2024, casa, fora).catch(() => "")
    : "";

  let runId = request.headers.get(RUN)?.trim() || undefined;
  const provider = createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers);
      if (runId && !headers.has(RUN)) headers.set(RUN, runId);
      const res = await fetch(input, { ...init, headers });
      runId ??= res.headers.get(RUN)?.trim() || undefined;
      if (!res.ok) {
        const msg = await res.clone().text().catch(() => "");
        throw Object.assign(new Error(msg || res.statusText), { status: res.status });
      }
      return res;
    },
  });

  const result = streamText({
    model: provider.responses("openai/gpt-6.1-sol"),
    system:
      "Você é um técnico e analista tático de futebol. Responda em português do Brasil, em Markdown simples, sob a ótica do time indicado como 'meu time' (o mandante, salvo indicação no contexto). Estruture: **Leitura do adversário** (estilo, pontos fortes e fracos), **Escalação sugerida** (formação, ex. 4-3-3, e funções por setor; cite jogadores só se tiver segurança, senão use funções), **Plano com a bola**, **Plano sem a bola**, **Bola parada**, **Ajustes no 2º tempo** (2-3 substituições/mudanças conforme o placar). Seja direto e prático. Avise brevemente que elencos podem estar desatualizados. Se receber estatísticas reais, comece com uma seção **Números** e use-as na análise.",
    messages: [
      {
        role: "user",
        content: `Meu time: ${casa}. Adversário: ${fora}.${contexto ? `\nContexto: ${contexto}` : ""}${stats ? `\n\n${stats}` : ""}`,
      },
    ],
    abortSignal: request.signal,
    providerOptions: {
      openai: {
        store: false,
        forceReasoning: true,
        reasoningEffort: "low",
        reasoningSummary: "auto",
        include: ["reasoning.encrypted_content"],
      },
    },
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of result.textStream) controller.enqueue(encoder.encode(chunk));
      } catch (e) {
        const status = (e as { status?: number }).status ?? (e as { statusCode?: number }).statusCode;
        const msg =
          status === 429
            ? "Muitas requisições. Aguarde um pouco e tente de novo."
            : status === 402
              ? "Créditos de IA esgotados. Adicione créditos em Configurações → Planos e créditos."
              : "Não foi possível gerar a análise agora.";
        controller.enqueue(encoder.encode(`\n\n⚠️ ${msg}`));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
