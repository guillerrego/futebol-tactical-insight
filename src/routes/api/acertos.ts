import { createFileRoute } from "@tanstack/react-router";
import { estatisticasDosPalpitesIA } from "@/lib/acertos.server";

export const Route = createFileRoute("/api/acertos")({
  server: { handlers: { GET: async () => {
    try { return Response.json(await estatisticasDosPalpitesIA()); }
    catch { return Response.json({ erro: "Não foi possível carregar os palpites." }, { status: 500 }); }
  } } },
});