import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Avisos no Telegram (pedido do usuário em 16/12/2026). Chamado pelo agendador do banco (`?turno=manha` para o
 * futebol, `?turno=noite` para a NBA; `?turno=teste` manda uma mensagem de teste). Lê as listas já guardadas do dia
 * (Certeiras, Múltipla da esperança, Top 8, Palpites da IA e IA da calculadora) e manda só o que ainda não começou.
 * Precisa de TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID nos Secrets do worker.
 */
type Turno = "manha" | "noite" | "teste";

async function enviar(token: string, chat: string, texto: string) {
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: texto, parse_mode: "HTML", disable_web_page_preview: true }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = await r.json().catch(() => ({})) as { ok?: boolean; description?: string };
  if (!r.ok || !j.ok) throw new Error(`Telegram recusou: ${j.description ?? r.status}`);
}

export const Route = createFileRoute("/api/public/jobs/avisos")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const token = process.env["TELEGRAM_BOT_TOKEN"]?.trim(), chat = process.env["TELEGRAM_CHAT_ID"]?.trim();
        if (!token || !chat) return Response.json({ ok: false, erro: "Faltam TELEGRAM_BOT_TOKEN e/ou TELEGRAM_CHAT_ID nos Secrets do worker." }, { status: 400 });
        const turno = (new URL(request.url).searchParams.get("turno") ?? "manha") as Turno;
        const app = (process.env["ENDERECO_APP"] ?? "https://craque-ia.guyllerregoo.workers.dev").replace(/\/$/, "");
        if (turno === "teste") {
          await enviar(token, chat, `✅ <b>Craque IA</b> conectado. Os avisos das melhores oportunidades vão chegar aqui.\n<a href="${app}">Abrir o app</a>`);
          return Response.json({ ok: true, turno });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const lib = await import("@/lib/avisos");
        const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
        const ler = async <T,>(chave: string) => ((await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", chave).maybeSingle()).data?.resposta ?? null) as T | null;
        type P = import("@/lib/avisos").PernaAviso;
        type Mult = { odd: number; chance: number; pernas: P[] };
        const blocos: import("@/lib/avisos").BlocoAviso[] = [];
        const vivo = (p: P) => lib.naoComecou(p);
        const esporte = turno === "manha" ? "futebol" : "nba";
        const doTurno = (p: P) => p.esporte === esporte;
        // O que for enviado fica guardado do jeito que chegou (estatística "Enviados no Telegram", 16/12/2026).
        type Perna = import("@/lib/palpites-dia").PalpiteDia["pernas"][number];
        const enviados: { bloco: string; palpite: import("@/lib/palpites-dia").PalpiteDia }[] = [];
        const guardar = (bloco: string, pernas: P[], odd: number, chance: number) =>
          enviados.push({ bloco, palpite: { tipo: pernas.length > 1 ? "multipla" : "simples", pernas: pernas as unknown as Perna[], odd, chance } });

        // 1. Palpites da IA do dia e Certeiras (simples e múltiplas).
        const ia = await ler<{ palpites: (P & { confianca: string })[] }>(`ia-dia:${hoje}`);
        const iaSel = (ia?.palpites ?? []).filter((p) => vivo(p) && doTurno(p)).sort((a, b) => b.chance - a.chance).slice(0, 5);
        iaSel.forEach((p) => guardar("🤖 IA do dia", [p], p.odd ?? 0, p.chance));
        const iaLinhas = iaSel.map((p) => lib.linhaPerna(p, p.confianca === "alta" ? " · ⭐" : ""));
        blocos.push({ titulo: "🤖 Palpites da IA do dia", linhas: iaLinhas });
        const cert = await ler<{ palpites: (Mult & { tipo: string })[] }>(`dia4:${hoje}`);
        const certSel = (cert?.palpites ?? []).filter((m) => m.pernas.every(vivo) && m.pernas.some(doTurno));
        certSel.forEach((m) => guardar("🎯 Certeiras", m.pernas, m.odd, m.chance));
        blocos.push({ titulo: "🎯 Certeiras", linhas: certSel.map((m) => (m.pernas.length === 1 ? lib.linhaPerna(m.pernas[0]!) : lib.linhaMultipla("Múltipla", m.pernas, m.odd, m.chance))) });

        // 2. Top 8 dos panoramas do esporte do turno.
        const top = await ler<{ itens: (P & { confianca: string })[] }>(`top8:${turno === "manha" ? "futebol" : "nba"}:${hoje}`);
        const topSel = (top?.itens ?? []).filter(vivo).slice(0, 8);
        topSel.forEach((p) => guardar("🏆 Top 8", [p], p.odd ?? 0, p.chance));
        blocos.push({ titulo: `🏆 Top 8 dos panoramas`, linhas: topSel.map((p) => lib.linhaPerna(p, p.confianca === "alta" ? " · ⭐" : "")) });

        // 3. Múltipla da esperança (de manhã; mistura futebol e NBA).
        if (turno === "manha") {
          const m3 = await ler<{ multiplas: Mult[]; alta?: Mult; espelho?: Mult & { virada: number } }>(`mult3:${hoje}`);
          const ms = (m3?.multiplas ?? []).filter((m) => m.pernas.every(vivo));
          ms.forEach((m) => guardar("💰 Múltipla da esperança", m.pernas, m.odd, m.chance));
          const linhas = ms.map((m, i) => lib.linhaMultipla(`Múltipla ${i + 1}`, m.pernas, m.odd, m.chance));
          if (m3?.alta && m3.alta.pernas.every(vivo)) { linhas.push(lib.linhaMultipla("🚀 Odd 7,5+", m3.alta.pernas, m3.alta.odd, m3.alta.chance)); guardar("🚀 Odd 7,5+", m3.alta.pernas, m3.alta.odd, m3.alta.chance); }
          if (m3?.espelho && m3.espelho.pernas.every(vivo)) { linhas.push(lib.linhaMultipla("🪞 Espelho da 7,5+", m3.espelho.pernas, m3.espelho.odd, m3.espelho.chance)); guardar("🪞 Espelho", m3.espelho.pernas, m3.espelho.odd, m3.espelho.chance); }
          blocos.push({ titulo: "💰 Múltipla da esperança", linhas });
        }

        // 4. NBA à noite: IA da calculadora (lado escolhido nos pontos totais).
        if (turno === "noite") {
          const { data: rows } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "nba-calc:%").gte("atualizado_em", new Date(Date.now() - 2 * 86_400_000).toISOString());
          type C = { id: string; jogo: string; hora: string; desvio: number; ia?: { total: number; lado: "mais" | "menos"; linha: number; odd?: number; confianca: string; motivo: string } };
          const calc = (rows ?? []).map((r) => r.resposta as unknown as C).filter((c) => c?.ia && lib.naoComecou(c) && c.ia.confianca !== "baixa").sort((a, b) => a.hora.localeCompare(b.hora));
          const { chanceMaisNBA } = await import("@/lib/nba-pontuacao");
          for (const c of calc) {
            const mais = chanceMaisNBA(c.ia!.total, c.desvio, c.ia!.linha);
            guardar("🧮 IA da calculadora", [{ esporte: "nba", fixture: Number(c.id), jogo: c.jogo, hora: c.hora, mercado: `${c.ia!.lado === "mais" ? "Mais" : "Menos"} de ${c.ia!.linha} pontos`, chance: c.ia!.lado === "mais" ? mais : Math.round((100 - mais) * 10) / 10, ...(c.ia!.odd ? { odd: c.ia!.odd } : {}) } as P], c.ia!.odd ?? 0, c.ia!.lado === "mais" ? mais : 100 - mais);
          }
          blocos.push({ titulo: "🧮 IA da calculadora (pontos totais)", linhas: calc.map((c) => lib.linhaPerna({ esporte: "nba", jogo: c.jogo, hora: c.hora, mercado: `${c.ia!.lado === "mais" ? "Mais" : "Menos"} de ${c.ia!.linha} pontos`, chance: 0, ...(c.ia!.odd ? { odd: c.ia!.odd } : {}) }).replace(" · 0%", ` · total ${c.ia!.total} · confiança ${c.ia!.confianca === "media" ? "média" : c.ia!.confianca}`)) });
        }

        const titulo = turno === "manha" ? `⚽ Melhores oportunidades de hoje (${hoje.split("-").reverse().join("/")})` : `🏀 NBA de hoje à noite (${hoje.split("-").reverse().join("/")})`;
        if (!blocos.some((b) => b.linhas.length)) return Response.json({ ok: true, turno, enviado: false, motivo: "nada para mandar" });
        const partes = lib.montarMensagem(titulo, blocos, `Odds lidas quando as listas saíram: confira na 99play antes de apostar. <a href="${app}">Abrir o Craque IA</a>`);
        for (const p of partes) await enviar(token, chat, p);
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: `tg:${hoje}:${turno}`, resposta: { enviados, enviadoEm: new Date().toISOString() } as unknown as import("@/integrations/supabase/types").Json, atualizado_em: new Date().toISOString() });
        return Response.json({ ok: true, turno, enviado: true, mensagens: partes.length, blocos: blocos.map((b) => [b.titulo, b.linhas.length]) });
      },
    },
  },
});
