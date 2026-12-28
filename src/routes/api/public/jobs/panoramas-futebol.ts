import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Panorama automático do futebol (pedido do usuário em 14/12/2026: "gerar o panorama de todos"). Chamado pelo
 * agendador do banco de hora em hora (minuto 25, depois da atualização dos jogos): gera o panorama de cada jogo que
 * começa entre 30 minutos e 3 horas, uma vez por jogo (pula quem já tem panorama feito nas últimas 6 horas).
 * Cada panorama é uma chamada à IA (gasta crédito). No máximo 20 jogos por rodada, 3 ao mesmo tempo.
 * Desde 26/12/2026 (pedido do usuário: panoramas todos os dias às 08:00 e 14:00 de Brasília), o agendador chama com
 * `?janela=manha` (08:00–08:25) faz os jogos do dia inteiro (desde 28/12/2026; antes só até 14:30) e
 * `?janela=tarde` (14:00–14:25) atualiza os jogos da tarde/noite cujo panorama é de antes das 13:55 (dados iguais = cache),
 * várias vezes seguidas para passar de 20 jogos; sem `janela`, continua o comportamento antigo (30 min a 3 h).
 * `?janela=pre50` (de 10 em 10 min): refaz o panorama dos jogos que começam entre 45 e 55 min, mesmo já tendo um,
 * e avisa no Telegram o que mudou em relação ao anterior (palpites que entraram/saíram, chance que mudou 5+ pontos,
 * desfalques). Se os dados do jogo não mudaram, o panorama sai do cache e não há aviso.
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
        const janela = new URL(request.url).searchParams.get("janela");
        // Fim da janela no horário de Brasília (UTC−3) do dia de hoje.
        const hojeBR = new Date(agora - 3 * 3600_000).toISOString().slice(0, 10);
        const pre50 = janela === "pre50";
        const inicioJanela = pre50 ? agora + 45 * 60_000 : agora + DE_MS;
        const fimJanela = pre50 ? agora + 55 * 60_000 : janela === "manha" || janela === "tarde" ? Date.parse(`${hojeBR}T23:59:59-03:00`) : agora + ATE_MS;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: prev } = await supabaseAdmin.from("previsoes").select("fixture_id, hora, payload")
          .gt("hora", new Date(inicioJanela).toISOString()).lte("hora", new Date(fimJanela).toISOString()).order("hora");
        const candidatos = (prev ?? []).filter((p) => {
          const pl = p.payload as { placar?: string | null; status?: string } | null;
          return !pl?.placar && (!pl?.status || ["NS", "TBD"].includes(pl.status));
        }).map((p) => Number(p.fixture_id));
        if (!candidatos.length) return Response.json({ ok: true, janela, candidatos: 0, gerados: 0 });
        const { data: feitos } = await supabaseAdmin.from("analises_futebol_cache").select("chave, resposta")
          .in("chave", candidatos.map((id) => `panorama-pre:${id}`));
        // Tarde: só conta como feito o panorama gerado depois das 13:55 de hoje (o da manhã é atualizado).
        const corteTarde = Date.parse(`${hojeBR}T13:55:00-03:00`);
        const recente = new Set((feitos ?? []).filter((r) => { const g = Date.parse((r.resposta as { geradoEm?: string } | null)?.geradoEm ?? "");
          return janela === "tarde" ? g >= corteTarde : agora - g < REFAZER_MS; }).map((r) => Number(r.chave.slice("panorama-pre:".length))));
        const fila = candidatos.filter((id) => pre50 || !recente.has(id)).slice(0, MAX_POR_RODADA);
        type Pan = import("@/lib/panorama-mudancas").PanGuardado;
        const lerPan = async (ids: number[]) => {
          const { data } = await supabaseAdmin.from("analises_futebol_cache").select("chave, resposta").in("chave", ids.map((id) => `pan:${id}`));
          return new Map((data ?? []).map((r) => [Number(r.chave.slice(4)), r.resposta as unknown as Pan]));
        };
        const antes = pre50 && fila.length ? await lerPan(fila) : new Map<number, Pan>();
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
        // 50 min antes: compara com o panorama anterior e avisa no Telegram o que mudou.
        const avisos: { fixture: number; enviado: boolean; erro?: string }[] = [];
        if (pre50 && antes.size) {
          const depois = await lerPan([...antes.keys()]);
          const token = process.env["TELEGRAM_BOT_TOKEN"]?.trim(), chat = process.env["TELEGRAM_CHAT_ID"]?.trim();
          const app = (process.env["ENDERECO_APP"] ?? "https://craque-ia.guyllerregoo.workers.dev").replace(/\/$/, "");
          const { diferencasPanorama, textoMudancas } = await import("@/lib/panorama-mudancas");
          for (const [id, a] of antes) {
            const d = depois.get(id);
            if (!d || !a?.palpites || d.geradoEm === a.geradoEm) continue;
            const dif = diferencasPanorama(a, d);
            if (!dif.algo) continue;
            if (!token || !chat) { avisos.push({ fixture: id, enviado: false, erro: "sem Telegram" }); continue; }
            try {
              const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chat_id: chat, text: textoMudancas(a, d, dif, app), parse_mode: "HTML", disable_web_page_preview: true }), signal: AbortSignal.timeout(15_000) });
              avisos.push({ fixture: id, enviado: r.ok });
            } catch (e) { avisos.push({ fixture: id, enviado: false, erro: String(e) }); }
          }
        }
        return Response.json({ ok: true, janela, avisos, candidatos: candidatos.length, jaTinham: recente.size, gerados: resultados.filter((x) => x.ok).length, falhas: resultados.filter((x) => !x.ok) });
      },
    },
  },
});
