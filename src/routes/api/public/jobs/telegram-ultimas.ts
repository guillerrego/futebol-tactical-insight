import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Diagnóstico (16/12/2026): mostra o formato das últimas mensagens recebidas pelo robô do Telegram (getUpdates), só do
 * chat do usuário, para ver como a 99play compartilha um bilhete. Devolve tipo, texto, links e legendas — sem o token.
 */
export const Route = createFileRoute("/api/public/jobs/telegram-ultimas")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const token = process.env["TELEGRAM_BOT_TOKEN"]?.trim(), chat = process.env["TELEGRAM_CHAT_ID"]?.trim();
        if (!token || !chat) return Response.json({ ok: false, erro: "Telegram não configurado." }, { status: 400 });
        const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=20&allowed_updates=${encodeURIComponent('["message"]')}`, { signal: AbortSignal.timeout(15_000) });
        const j = await r.json() as { ok?: boolean; description?: string; result?: { message?: Record<string, unknown> & { chat?: { id?: number } } }[] };
        if (!j.ok) return Response.json({ ok: false, erro: j.description ?? r.status });
        const msgs = (j.result ?? []).map((u) => u.message).filter((m) => m && String(m.chat?.id) === chat).map((m) => {
          const x = m as { date?: number; text?: string; caption?: string; entities?: { type: string; url?: string; offset: number; length: number }[]; caption_entities?: { type: string; url?: string }[];
            photo?: unknown[]; document?: { mime_type?: string; file_name?: string }; forward_origin?: unknown; via_bot?: { username?: string }; reply_markup?: unknown };
          return { quando: x.date ? new Date(x.date * 1000).toISOString() : null, texto: x.text?.slice(0, 1500) ?? null, legenda: x.caption?.slice(0, 800) ?? null,
            links: [...(x.entities ?? []), ...(x.caption_entities ?? [])].map((e) => e.url ?? (x.text ? x.text.slice((e as { offset: number }).offset, (e as { offset: number }).offset + (e as { length: number }).length) : e.type)),
            foto: !!x.photo?.length, documento: x.document ? `${x.document.mime_type ?? ""} ${x.document.file_name ?? ""}` : null, encaminhada: !!x.forward_origin, viaBot: x.via_bot?.username ?? null, botoes: !!x.reply_markup };
        });
        return Response.json({ ok: true, mensagens: msgs });
      },
    },
  },
});
