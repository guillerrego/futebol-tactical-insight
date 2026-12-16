import { createFileRoute } from "@tanstack/react-router";

/**
 * Robô do Telegram (16/12/2026, pedido do usuário: "fazendo a aposta na 99play, ir computando direto no app"):
 * o usuário compartilha o bilhete (foto) com o robô; a IA lê, o app acha os jogos e registra em Minhas apostas, e o
 * robô responde com o que registrou. Só aceita mensagens do chat do dono (TELEGRAM_CHAT_ID) e com o segredo do webhook.
 */
export async function segredoWebhook(): Promise<string> {
  const base = `${process.env["CRON_SECRET"]?.trim() ?? ""}:telegram`;
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(base));
  return Array.from(new Uint8Array(h), (n) => n.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

async function tg(token: string, metodo: string, corpo: Record<string, unknown>) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(20_000) });
  return await r.json().catch(() => ({})) as { ok?: boolean; result?: unknown; description?: string };
}

export const Route = createFileRoute("/api/public/telegram")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== await segredoWebhook()) return new Response("proibido", { status: 403 });
        const token = process.env["TELEGRAM_BOT_TOKEN"]?.trim(), chat = process.env["TELEGRAM_CHAT_ID"]?.trim();
        if (!token || !chat) return Response.json({ ok: true });
        const u = await request.json().catch(() => null) as { update_id?: number; message?: { message_id: number; chat?: { id?: number }; text?: string; photo?: { file_id: string; file_unique_id: string; width: number }[]; document?: { file_id: string; file_unique_id: string; mime_type?: string } } } | null;
        const m = u?.message;
        if (!m || String(m.chat?.id) !== chat) return Response.json({ ok: true });
        const responder = (texto: string) => tg(token, "sendMessage", { chat_id: chat, text: texto, parse_mode: "HTML", reply_to_message_id: m.message_id, disable_web_page_preview: true });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // O Telegram reenvia se demorar: cada atualização é processada uma vez só.
        const chaveU = `tg-update:${u!.update_id}`;
        const { data: ja } = await supabaseAdmin.from("analises_futebol_cache").select("chave").eq("chave", chaveU).maybeSingle();
        if (ja) return Response.json({ ok: true });
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: chaveU, resposta: { em: new Date().toISOString() }, atualizado_em: new Date().toISOString() });
        const foto = m.photo?.length ? m.photo.reduce((a, b) => (b.width > a.width ? b : a)) : m.document?.mime_type?.startsWith("image/") ? m.document : null;
        if (!foto) {
          await responder("Me mande o <b>bilhete da 99play</b> (compartilhar → Telegram, ou um print) que eu registro a aposta em Minhas apostas. 📲");
          return Response.json({ ok: true });
        }
        const chaveF = `tg-bilhete:${foto.file_unique_id}`;
        const { data: repetido } = await supabaseAdmin.from("analises_futebol_cache").select("chave").eq("chave", chaveF).maybeSingle();
        if (repetido) { await responder("Esse bilhete já foi registrado antes. ✅"); return Response.json({ ok: true }); }
        try {
          const f = await tg(token, "getFile", { file_id: foto.file_id }) as { result?: { file_path?: string } };
          if (!f.result?.file_path) throw new Error("não consegui baixar a imagem");
          const img = await fetch(`https://api.telegram.org/file/bot${token}/${f.result.file_path}`, { signal: AbortSignal.timeout(20_000) });
          const bytes = new Uint8Array(await img.arrayBuffer());
          const tipo = (foto as { mime_type?: string }).mime_type ?? "image/jpeg";
          const { lerImagemBilhete, registrarBilhete } = await import("@/lib/bilhete.server");
          const apostas = await lerImagemBilhete(bytes, tipo);
          const { data: cfg } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", "telegram-usuario").maybeSingle();
          const userId = (cfg?.resposta as { userId?: string } | null)?.userId;
          if (!userId) throw new Error("dono do robô não configurado");
          const texto = await registrarBilhete(supabaseAdmin, apostas, userId);
          if (apostas.length) await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: chaveF, resposta: { apostas, em: new Date().toISOString() } as never, atualizado_em: new Date().toISOString() });
          await responder(texto);
        } catch (e) {
          console.error("Bilhete pelo Telegram", e);
          await responder(`⚠️ Não consegui registrar esse bilhete agora (${String(e).slice(0, 120)}). Tente de novo ou registre em Minhas apostas.`);
        }
        return Response.json({ ok: true });
      },
    },
  },
});
