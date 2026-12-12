import { createFileRoute } from "@tanstack/react-router";
import { handleJogos } from "@/lib/jogos.server";

export const Route = createFileRoute("/api/jogos")({
  server: { handlers: { GET: async ({ request }) => {
    const { podeAtualizarFonte } = await import("@/lib/seguranca-esportes.server");
    return handleJogos(request, false, await podeAtualizarFonte(request));
  } } },
});
