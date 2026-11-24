import { createFileRoute } from "@tanstack/react-router";
import { handleJogos } from "@/lib/jogos.server";

export const Route = createFileRoute("/api/jogos")({
  server: { handlers: { GET: ({ request }) => handleJogos(request) } },
});
