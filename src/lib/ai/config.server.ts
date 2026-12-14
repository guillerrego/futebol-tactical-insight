// Configuração da IA (antes: gateway do Lovable). Usa a API da OpenAI direto.
// Secrets: OPENAI_API_KEY (obrigatório para a IA), OPENAI_MODEL e OPENAI_BASE_URL (opcionais).
export function configIA(): { apiKey: string; baseURL: string; model: string } | null {
  const apiKey = process.env["OPENAI_API_KEY"]?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseURL: process.env["OPENAI_BASE_URL"] || "https://api.openai.com/v1",
    model: process.env["OPENAI_MODEL"] || "gpt-6.1-sol",
  };
}
