import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Panorama automático da NBA (pedido do usuário em 14/12/2026, igual ao do futebol). Chamado pelo agendador do banco
 * de hora em hora (minuto 35): gera o panorama de cada jogo que começa entre 30 minutos e 3 horas, uma vez por jogo
 * (pula quem já tem panorama feito nas últimas 6 horas). Cada panorama é uma chamada à IA (gasta crédito).
 * Jogos pelo placar da ESPN nas datas de ontem, hoje e amanhã (a data da ESPN é a dos EUA).
 */
const DE_MS = 30 * 60_000;
const ATE_MS = 3 * 3600_000;
const REFAZER_MS = 6 * 3600_000;
const MAX_POR_RODADA = 15;

export const Route = createFileRoute("/api/public/jobs/panoramas-nba")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const agora = Date.now();
        const { carregarNBA } = await import("@/lib/nba.server");
        const hoje = agora - 3 * 3600_000;
        const datas = [-1, 0, 1].map((d) => new Date(hoje + d * 86_400_000).toISOString().slice(0, 10));
        const porId = new Map<string, { id: string; data: string }>();
        for (const d of datas) {
          for (const j of await carregarNBA(d).catch(() => [])) {
            const t = Date.parse(j.hora);
            if (!j.encerrado && t > agora + DE_MS && t <= agora + ATE_MS && !porId.has(j.id)) porId.set(j.id, { id: j.id, data: d });
          }
        }
        // Calculadora: guarda os palpites do dia (e a versão com fase recente) sem depender de alguém abrir a aba Pontuação.
        const { calcularDoDiaNBA } = await import("@/lib/nba-calculadora.functions");
        const calc = await Promise.all(datas.slice(0, 2).map((d) => calcularDoDiaNBA({ data: d }).then((r) => r.palpites.length).catch((e: unknown) => { console.error("Calculadora NBA (tarefa)", e); return 0; })));
        // IA da calculadora (16/12/2026): uma análise por jogo na mesma janela do panorama.
        const { gerarIACalculadoraNBA } = await import("@/lib/nba-calculadora.functions");
        const iaCalc = await gerarIACalculadoraNBA().catch((e: unknown) => ({ erro: String(e).slice(0, 200) }));
        const candidatos = [...porId.values()];
        if (!candidatos.length) return Response.json({ ok: true, calculadora: calc, iaCalc, candidatos: 0, gerados: 0 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: feitos } = await supabaseAdmin.from("analises_futebol_cache").select("chave, resposta").in("chave", candidatos.map((c) => `panorama-nba:${c.id}`));
        const recente = new Set((feitos ?? []).filter((r) => agora - Date.parse((r.resposta as { geradoEm?: string } | null)?.geradoEm ?? "") < REFAZER_MS).map((r) => r.chave.slice("panorama-nba:".length)));
        const lista = candidatos.filter((c) => !recente.has(c.id)).slice(0, MAX_POR_RODADA);
        const { gerarPanoramaNBA } = await import("@/lib/panorama-nba.functions");
        const resultados: { evento: string; ok: boolean; erro?: string }[] = [];
        await Promise.all(Array.from({ length: 2 }, async () => {
          for (let c = lista.shift(); c; c = lista.shift()) {
            const r = await gerarPanoramaNBA({ eventoId: c.id, data: c.data, gerar: true }).catch((e: unknown) => ({ erro: String(e) }));
            resultados.push("texto" in r ? { evento: c.id, ok: true } : { evento: c.id, ok: false, erro: "erro" in r ? r.erro : "sem resposta" });
            // A IA bloqueada (sem crédito, chave recusada) não volta nesta rodada: para de tentar.
            if ("erro" in r && /crédito|bloque|chave|quota|configurad/i.test(r.erro)) lista.length = 0;
          }
        }));
        return Response.json({ ok: true, calculadora: calc, iaCalc, candidatos: candidatos.length, jaTinham: recente.size, gerados: resultados.filter((x) => x.ok).length, falhas: resultados.filter((x) => !x.ok) });
      },
    },
  },
});
