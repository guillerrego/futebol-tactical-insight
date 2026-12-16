import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Aquece os históricos (15/12/2026: cada histórico só era reconferido quando alguém abria a página dele, e ficavam
 * palpites parados em "aguardando"). Chamada pelo agendador do banco com
 * `?so=<nome>` — uma seção por requisição, cada uma com seu próprio limite — ou sem `so` para listar os nomes.
 * Cada carregador grava o próprio cache, então o painel e as páginas de estatísticas leem tudo pronto.
 */
const SECOES: Record<string, () => Promise<unknown>> = {
  ev: async () => (await import("@/lib/acertos.server")).handleAcertos(),
  certeiras: async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoDia(),
  repetidos: async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoRepetidos(),
  pinnacle: async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoPinnacle(),
  "ia-dia": async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoIADia(),
  mercados: async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoMelhoresMercados(),
  panorama: async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoPanorama(),
  "panorama-nba": async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoPanoramaNBA(),
  "top8-futebol": async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoTop8("futebol"),
  "top8-nba": async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoTop8("nba"),
  esperanca: async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoTres(),
  "nba-totais": async () => (await import("@/lib/nba-palpites.functions")).carregarHistoricoPalpitesNBA(),
  "nba-calculadora": async () => (await import("@/lib/nba-calculadora.functions")).carregarHistoricoCalculadora(),
  "nba-jogadores": async () => (await import("@/lib/nba-jogadores.server")).historicoJogadoresNBA(),
  "nba-forma": async () => (await import("@/lib/nba-jogadores.server")).historicoJogadoresNBA("nba-forma:"),
  "nba-multipla": async () => (await import("@/lib/nba-jogadores.server")).historicoMultiplasNBA(),
  "nba-odd50": async () => (await import("@/lib/nba-jogadores.server")).historicoMultiplasNBA("nba-odd50:"),
  telegram: async () => (await import("@/lib/palpites-dia.functions")).carregarHistoricoTelegram(),
  "futebol-1x2": async () => (await import("@/lib/modelo-futebol.functions")).carregarComparacao1x2(),
  "nba-combinada": async () => (await import("@/lib/nba-combinada.server")).historicoCombinadasNBA(),
};
export const SECOES_ESTATISTICAS = Object.keys(SECOES);

export const Route = createFileRoute("/api/public/jobs/aquecer-estatisticas")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const so = new URL(request.url).searchParams.get("so");
        if (!so) return Response.json({ ok: true, secoes: SECOES_ESTATISTICAS });
        const f = SECOES[so];
        if (!f) return Response.json({ ok: false, erro: `seção desconhecida: ${so}` }, { status: 400 });
        const t = Date.now();
        try {
          await f();
          return Response.json({ ok: true, so, ms: Date.now() - t });
        } catch (e) {
          console.error("aquecer", so, e);
          return Response.json({ ok: false, so, ms: Date.now() - t, erro: String(e).slice(0, 300) }, { status: 500 });
        }
      },
    },
  },
});
