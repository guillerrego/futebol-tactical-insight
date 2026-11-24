import { createFileRoute } from "@tanstack/react-router";
import { handlePalpite } from "@/lib/palpite.server";

export const Route = createFileRoute("/api/palpite")({
  server: { handlers: { POST: ({ request }) => handlePalpite(request) } },
});
