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
        const turnoRaw = new URL(request.url).searchParams.get("turno") ?? "manha";
        if (!["manha", "noite", "teste"].includes(turnoRaw)) return Response.json({ ok: false, erro: `turno inválido: ${turnoRaw}` }, { status: 400 });
        const turno = turnoRaw as Turno;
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
        type Mult = { odd: number; chance: number; pernas: P[]; casa?: string };
        const vivo = (p: P) => lib.naoComecou(p);
        const esporte = turno === "manha" ? "futebol" : "nba";
        const doTurno = (p: P) => p.esporte === esporte;
        // O que for enviado fica guardado do jeito que chegou (estatística "Enviados no Telegram", 16/12/2026).
        type Perna = import("@/lib/palpites-dia").PalpiteDia["pernas"][number];
        type Sel = { bloco: string; pernas: P[]; odd: number; chance: number; rotulo?: string; extra?: string; par?: string; casa?: string };
        const sel: Sel[] = [];

        // 1. Palpites da IA do dia e Certeiras (simples e múltiplas).
        const ia = await ler<{ palpites: (P & { confianca: string })[] }>(`ia-dia:${hoje}`);
        (ia?.palpites ?? []).filter((p) => vivo(p) && doTurno(p)).sort((a, b) => b.chance - a.chance).slice(0, 5)
          .forEach((p) => sel.push({ bloco: "🤖 IA do dia", pernas: [p], odd: p.odd ?? 0, chance: p.chance, extra: p.confianca === "alta" ? " · ⭐" : "" }));
        const cert = await ler<{ palpites: Mult[] }>(`dia4:${hoje}`);
        (cert?.palpites ?? []).filter((m) => m.pernas.every(vivo) && m.pernas.some(doTurno))
          .forEach((m) => sel.push({ bloco: "🎯 Certeiras", pernas: m.pernas, odd: m.odd, chance: m.chance, rotulo: "Múltipla" }));

        // 2. Top 8 dos panoramas do esporte do turno.
        const top = await ler<{ itens: (P & { confianca: string })[] }>(`top8:${esporte}:${hoje}`);
        (top?.itens ?? []).filter(vivo).slice(0, 8).forEach((p) => sel.push({ bloco: "🏆 Top 8", pernas: [p], odd: p.odd ?? 0, chance: p.chance, extra: p.confianca === "alta" ? " · ⭐" : "" }));

        // 3. Múltipla da esperança (de manhã; mistura futebol e NBA).
        if (turno === "manha") {
          const m3 = await ler<{ multiplas: Mult[]; alta?: Mult; espelho?: Mult }>(`mult3:${hoje}`);
          (m3?.multiplas ?? []).filter((m) => m.pernas.every(vivo)).forEach((m, i) => sel.push({ bloco: "💰 Múltipla da esperança", pernas: m.pernas, odd: m.odd, chance: m.chance, rotulo: `Múltipla ${i + 1}` }));
          if (m3?.alta && m3.alta.pernas.every(vivo)) sel.push({ bloco: "🚀 Odd 7,5+", pernas: m3.alta.pernas, odd: m3.alta.odd, chance: m3.alta.chance, ...(m3.alta.casa ? { casa: m3.alta.casa } : {}), rotulo: m3.alta.casa && m3.alta.casa !== "99play" ? `🚀 Odd 7,5+ (faça na ${m3.alta.casa === "1win" ? "1win" : "Velvet Spin"})` : "🚀 Odd 7,5+" });
          if (m3?.espelho && m3.espelho.pernas.every(vivo)) sel.push({ bloco: "🪞 Espelho", pernas: m3.espelho.pernas, odd: m3.espelho.odd, chance: m3.espelho.chance, rotulo: "🪞 Espelho da 7,5+", par: "🚀 Odd 7,5+" });
        }

        // 4. NBA à noite: IA da calculadora (lado escolhido nos pontos totais).
        if (turno === "noite") {
          const { data: rows } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "nba-calc:%").gte("atualizado_em", new Date(Date.now() - 2 * 86_400_000).toISOString());
          type C = { id: string; jogo: string; hora: string; desvio: number; ia?: { total: number; lado: "mais" | "menos"; linha: number; odd?: number; confianca: string; motivo: string } };
          const { chanceMaisNBA } = await import("@/lib/nba-pontuacao");
          (rows ?? []).map((r) => r.resposta as unknown as C).filter((c) => c?.ia && lib.naoComecou(c) && c.ia.confianca !== "baixa").sort((a, b) => a.hora.localeCompare(b.hora)).forEach((c) => {
            const mais = chanceMaisNBA(c.ia!.total, c.desvio, c.ia!.linha), chance = Math.round((c.ia!.lado === "mais" ? mais : 100 - mais) * 10) / 10;
            sel.push({ bloco: "🧮 IA da calculadora", pernas: [{ esporte: "nba", fixture: Number(c.id), jogo: c.jogo, hora: c.hora, mercado: `${c.ia!.lado === "mais" ? "Mais" : "Menos"} de ${c.ia!.linha} pontos`, chance, ...(c.ia!.odd ? { odd: c.ia!.odd } : {}) } as P],
              odd: c.ia!.odd ?? 0, chance, extra: ` · total ${c.ia!.total} · confiança ${c.ia!.confianca === "media" ? "média" : c.ia!.confianca}` });
          });
        }

        // Sem o mesmo mercado em várias linhas no mesmo jogo (16/12/2026: pode ter mais de um palpite por jogo, mas não
        // "escanteios 10,5, 11,5 e 12,5"). Simples: por jogo + família do mercado fica o de mais valor (chance × odd), com
        // "aparece em N listas"; múltiplas só entram sem repetir jogo + família já mostrados (o espelho acompanha a 🚀).
        const chaveDe = (p: P) => `${p.esporte}:${p.jogo}:${lib.familiaMercado(p.mercado)}`;
        const listasDoJogo = new Map<string, Set<string>>();
        for (const x of sel) for (const p of x.pernas) listasDoJogo.set(chaveDe(p), (listasDoJogo.get(chaveDe(p)) ?? new Set()).add(x.bloco));
        const usados = new Set<string>(), mantidos = new Set<Sel>();
        const valor = (x: Sel) => x.chance * (x.odd > 1 ? x.odd : 1);
        for (const x of [...sel.filter((x) => x.pernas.length === 1)].sort((a, b) => valor(b) - valor(a) || b.chance - a.chance)) {
          const k = chaveDe(x.pernas[0]!);
          if (usados.has(k)) continue;
          usados.add(k); mantidos.add(x);
        }
        const blocosMantidos = new Set<string>();
        for (const x of sel.filter((x) => x.pernas.length > 1)) {
          if (x.par ? blocosMantidos.has(x.par) : !x.pernas.some((p) => usados.has(chaveDe(p)))) {
            mantidos.add(x); blocosMantidos.add(x.bloco); x.pernas.forEach((p) => usados.add(chaveDe(p)));
          }
        }
        const finais = sel.filter((x) => mantidos.has(x));
        const nota = (x: Sel) => { const n = x.pernas.length === 1 ? (listasDoJogo.get(chaveDe(x.pernas[0]!))?.size ?? 1) : 1; return n > 1 ? ` · 📌 em ${n} listas` : ""; };
        const ordem = ["🤖 IA do dia", "🎯 Certeiras", "🏆 Top 8", "🧮 IA da calculadora", "💰 Múltipla da esperança", "🚀 Odd 7,5+", "🪞 Espelho"];
        const titulos: Record<string, string> = { "🤖 IA do dia": "🤖 Palpites da IA do dia", "🎯 Certeiras": "🎯 Certeiras", "🏆 Top 8": "🏆 Top 8 dos panoramas", "🧮 IA da calculadora": "🧮 IA da calculadora (pontos totais)",
          "💰 Múltipla da esperança": "💰 Múltipla da esperança", "🚀 Odd 7,5+": "🚀 Odd 7,5+", "🪞 Espelho": "🪞 Espelho da 7,5+" };
        const blocos: import("@/lib/avisos").BlocoAviso[] = ordem.map((b) => ({ titulo: titulos[b]!, linhas: finais.filter((x) => x.bloco === b)
          .map((x) => (x.pernas.length === 1 ? lib.linhaPerna(x.pernas[0]!, `${x.extra ?? ""}${nota(x)}`) : lib.linhaMultipla(x.rotulo ?? "Múltipla", x.pernas, x.odd, x.chance))) }));
        // Cerco "2 de 3" logo depois da 7,5+ (31/12/2026, pedido do usuário). Não entra nas estatísticas dos enviados.
        const alta = finais.find((x) => x.bloco === "🚀 Odd 7,5+");
        const cerco = alta ? lib.linhasCerco(alta.pernas, alta.odd, alta.casa) : [];
        if (cerco.length) { const i = blocos.findIndex((b) => b.titulo === titulos["🚀 Odd 7,5+"]); blocos.splice(i + 1, 0, { titulo: "🛡️ Cerco 2 de 3 da 7,5+ (opcional)", linhas: cerco }); }
        const enviados = finais.map((x) => ({ bloco: x.bloco, palpite: { tipo: x.pernas.length > 1 ? "multipla" as const : "simples" as const, pernas: x.pernas as unknown as Perna[], odd: x.odd, chance: x.chance } }));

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
