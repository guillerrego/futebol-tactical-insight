import { createFileRoute } from "@tanstack/react-router";
import { handleAcertos } from "@/lib/acertos.server";

export const Route = createFileRoute("/api/acertos")({
  server: { handlers: { GET: async ({ request }) => {
    const { podeAtualizarFonte } = await import("@/lib/seguranca-esportes.server");
    return handleAcertos(await podeAtualizarFonte(request));
  } } },
});
