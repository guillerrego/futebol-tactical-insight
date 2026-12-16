import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Listas do dia automáticas (pedido do usuário em 16/12/2026: "deixar o app todo igual ao que você fez hoje" — tudo
 * rodando sozinho). Uma seção por requisição (`?so=`), chamada pelo agendador do banco; cada uma monta e guarda a
 * lista de hoje (data de Brasília) do mesmo jeito que a tela, então o histórico fica completo sem abrir o app.
 * As listas guardam a primeira versão do dia e só completam o que falta, então chamar de novo não muda o que já saiu.
 */
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const SECOES: Record<string, (d: string) => Promise<unknown>> = {
  certeiras: async (d) => (await import("@/lib/palpites-dia.functions")).palpitesDoDiaInterno({ data: d }),
  esperanca: async (d) => (await import("@/lib/palpites-dia.functions")).tresMultiplasInterno({ data: d }),
  mercados: async (d) => (await import("@/lib/palpites-dia.functions")).melhoresMercadosDiaInterno({ data: d }),
  "ia-dia": async (d) => (await import("@/lib/palpites-dia.functions")).palpitesIADoDiaInterno({ data: d, gerar: true }),
  "top8-futebol": async (d) => (await import("@/lib/panorama-top.functions")).top8PanoramasInterno({ data: d, gerar: true, esporte: "futebol" }),
  "top8-nba": async (d) => (await import("@/lib/panorama-top.functions")).top8PanoramasInterno({ data: d, gerar: true, esporte: "nba" }),
  "nba-multipla": async (d) => (await import("@/lib/nba-jogadores.server")).multiplaDoDia(d, false),
  "nba-odd50": async (d) => (await import("@/lib/nba-jogadores.server")).multiplaOdd50(d, false),
  "nba-combinada": async (d) => (await import("@/lib/nba-combinada.server")).combinadaDoDia(d, false),
  "nba-forma": async (d) => (await import("@/lib/nba-jogadores.server")).destaquesDoisJogos(d, 1),
};

export const Route = createFileRoute("/api/public/jobs/listas-do-dia")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const so = new URL(request.url).searchParams.get("so");
        if (!so) return Response.json({ ok: true, secoes: Object.keys(SECOES) });
        const f = SECOES[so];
        if (!f) return Response.json({ ok: false, erro: `seção desconhecida: ${so}` }, { status: 400 });
        const t = Date.now(), d = hoje();
        try {
          const r = await f(d);
          const resumo = r && typeof r === "object" ? Object.fromEntries(Object.entries(r as Record<string, unknown>).filter(([k]) => ["erro", "aviso", "nenhuma", "nenhum"].includes(k))) : {};
          return Response.json({ ok: true, so, data: d, ms: Date.now() - t, ...resumo });
        } catch (e) {
          console.error("listas-do-dia", so, e);
          return Response.json({ ok: false, so, data: d, ms: Date.now() - t, erro: String(e).slice(0, 300) }, { status: 500 });
        }
      },
    },
  },
});
