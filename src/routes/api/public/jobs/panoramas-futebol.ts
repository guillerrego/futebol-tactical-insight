import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Panorama automático do futebol (pedido do usuário em 14/12/2026: "gerar o panorama de todos"). Chamado pelo
 * agendador do banco de hora em hora (minuto 25, depois da atualização dos jogos): gera o panorama de cada jogo que
 * começa entre 30 minutos e 3 horas, uma vez por jogo (pula quem já tem panorama feito nas últimas 6 horas).
 * Cada panorama é uma chamada à IA (gasta crédito). No máximo 20 jogos por rodada, 3 ao mesmo tempo.
 */
const DE_MS = 30 * 60_000;
const ATE_MS = 3 * 3600_000;
const REFAZER_MS = 6 * 3600_000;
const MAX_POR_RODADA = 20;

export const Route = createFileRoute("/api/public/jobs/panoramas-futebol")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const agora = Date.now();
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: prev } = await supabaseAdmin.from("previsoes").select("fixture_id, hora, payload")
          .gt("hora", new Date(agora + DE_MS).toISOString()).lte("hora", new Date(agora + ATE_MS).toISOString()).order("hora");
        const candidatos = (prev ?? []).filter((p) => {
          const pl = p.payload as { placar?: string | null; status?: string } | null;
          return !pl?.placar && (!pl?.status || ["NS", "TBD"].includes(pl.status));
        }).map((p) => Number(p.fixture_id));
        if (!candidatos.length) return Response.json({ ok: true, candidatos: 0, gerados: 0 });
        const { data: feitos } = await supabaseAdmin.from("analises_futebol_cache").select("chave, resposta")
          .in("chave", candidatos.map((id) => `panorama-pre:${id}`));
        const recente = new Set((feitos ?? []).filter((r) => agora - Date.parse((r.resposta as { geradoEm?: string } | null)?.geradoEm ?? "") < REFAZER_MS).map((r) => Number(r.chave.slice("panorama-pre:".length))));
        const fila = candidatos.filter((id) => !recente.has(id)).slice(0, MAX_POR_RODADA);
        const { gerarPanoramaFutebol } = await import("@/lib/panorama-futebol.functions");
        const resultados: { fixture: number; ok: boolean; erro?: string }[] = [];
        const lista = [...fila];
        await Promise.all(Array.from({ length: 3 }, async () => {
          for (let id = lista.shift(); id; id = lista.shift()) {
            const r = await gerarPanoramaFutebol({ fixture: id, gerar: true }).catch((e: unknown) => ({ erro: String(e) }));
            resultados.push("texto" in r ? { fixture: id, ok: true } : { fixture: id, ok: false, erro: "erro" in r ? r.erro : "sem resposta" });
            // A IA bloqueada (sem crédito, chave recusada) não volta nesta rodada: para de tentar.
            if ("erro" in r && /crédito|bloque|chave|quota|configurad/i.test(r.erro)) lista.length = 0;
          }
        }));
        return Response.json({ ok: true, candidatos: candidatos.length, jaTinham: recente.size, gerados: resultados.filter((x) => x.ok).length, falhas: resultados.filter((x) => !x.ok) });
      },
    },
  },
});
