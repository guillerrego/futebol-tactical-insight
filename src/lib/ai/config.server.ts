// Configuração da IA (antes: gateway do Lovable).
// Ordem: OPENAI_API_KEY (OpenAI) → GEMINI_API_KEY (Google Gemini, reserva). IA_PROVEDOR=gemini inverte.
// Opcionais: GEMINI_MODEL, OPENAI_MODEL, OPENAI_BASE_URL.
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { LanguageModel } from "ai";

export type ConfigIA = { provedor: "gemini" | "openai"; apiKey: string; baseURL: string; model: string };

export function configIA(): ConfigIA | null {
  // Preferência: OPENAI_API_KEY (mesmo modelo usado no Lovable); GEMINI_API_KEY fica de reserva.
  // IA_PROVEDOR=gemini força o Gemini mesmo com a chave da OpenAI cadastrada.
  const openai = process.env["OPENAI_API_KEY"]?.trim();
  const gemini = process.env["GEMINI_API_KEY"]?.trim();
  const forcaGemini = process.env["IA_PROVEDOR"]?.trim().toLowerCase() === "gemini";
  if (openai && !forcaGemini) {
    return {
      provedor: "openai",
      apiKey: openai,
      baseURL: process.env["OPENAI_BASE_URL"] || "https://api.openai.com/v1",
      model: process.env["OPENAI_MODEL"] || "gpt-6.1-sol",
    };
  }
  if (gemini) {
    return {
      provedor: "gemini",
      apiKey: gemini,
      baseURL: "https://generativelanguage.googleapis.com/v1beta",
      model: process.env["GEMINI_MODEL"]?.trim() || "gemini-3.6-flash",
    };
  }
  return null;
}

/** Modelo pronto para o AI SDK, do provedor configurado. */
export function modeloIA(config: Pick<ConfigIA, "apiKey" | "baseURL" | "model"> & { provedor?: ConfigIA["provedor"] }): LanguageModel {
  if (config.provedor === "gemini") {
    return createGoogleGenerativeAI({ apiKey: config.apiKey })(config.model);
  }
  const provider = createOpenAI({
    baseURL: `${config.baseURL.replace(/\/+$/, "").replace(/\/v1$/, "")}/v1`,
    apiKey: config.apiKey,
  });
  return provider.responses(config.model);
}

/** Opções do provedor: raciocínio leve, sem guardar dados na OpenAI. */
export function opcoesIA(config: { provedor?: ConfigIA["provedor"] }, extra: Record<string, unknown> = {}) {
  if (config.provedor === "gemini") return { google: { thinkingConfig: { thinkingBudget: 1024 } } };
  return { openai: { store: false, ...extra } };
}
