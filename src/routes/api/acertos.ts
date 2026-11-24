import { createFileRoute } from "@tanstack/react-router";
import { handleAcertos } from "@/lib/acertos.server";

export const Route = createFileRoute("/api/acertos")({
  server: { handlers: { GET: () => handleAcertos() } },
});
