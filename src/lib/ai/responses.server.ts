import { modeloIA, opcoesIA, type ConfigIA } from "./config.server";
import { streamText, Output, type ModelMessage } from "ai";
import { respostaAnaliseSchema } from "../analise-futebol";


export function createResponsesCall(
  request: Request,
  config: { baseURL: string; apiKey: string; model: string; provedor?: ConfigIA["provedor"] },
  messages: ModelMessage[],
  instructions?: string,
) {
  const reasoning = config.model !== "openai/chat-latest";
  const result = streamText({
    model: modeloIA(config),
    output: Output.object({ schema: respostaAnaliseSchema }),
    maxRetries: 0,
    maxOutputTokens: config.provedor === "gemini" ? 8000 : 2500,
    // AI SDK 6 lacks `instructions`: rename this key to `system` there.
    ...(instructions ? { instructions } : {}),
    messages,
    abortSignal: request.signal,
    providerOptions: opcoesIA(config, reasoning
      ? {
          forceReasoning: true,
          reasoningEffort: "low",
          reasoningSummary: "auto",
          include: ["reasoning.encrypted_content"],
        }
      : {}) as any,
  });
  return {
    result,
    response: () =>
      result.toUIMessageStreamResponse({ sendReasoning: true }),
  };
}

/** Chamada de texto livre (sem formato estruturado), para resumos curtos como o panorama ao vivo. */
export function createTextCall(
  request: Request,
  config: { baseURL: string; apiKey: string; model: string; provedor?: ConfigIA["provedor"] },
  messages: ModelMessage[],
  instructions: string,
) {
  return streamText({
    model: modeloIA(config),
    maxRetries: 0,
    // No Gemini o raciocínio conta dentro do limite: folga para o texto não sair cortado.
    maxOutputTokens: config.provedor === "gemini" ? 6000 : 1200,
    // Mesmo formato da chamada estruturada acima (AI SDK com `instructions`).
    ...{ instructions },
    messages,
    abortSignal: request.signal,
    providerOptions: opcoesIA(config, { forceReasoning: true, reasoningEffort: "low" }) as any,
  });
}
