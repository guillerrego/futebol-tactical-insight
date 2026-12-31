import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Teste (16/12/2026): o servidor do app consegue ler as odds da Velvet Spin (Altenar)? Só leitura, nada é gravado. */
const BASE = "https://velvetspin.fun/sports-native-api-apuesterapido4/api/v2";

async function tentar(caminho: string) {
  const inicio = Date.now();
  try {
    const r = await fetch(`${BASE}${caminho}`, {
      headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" },
      signal: AbortSignal.timeout(15_000),
    });
    const texto = await r.text();
    let resumo: unknown = texto.slice(0, 200);
    try {
      const j = JSON.parse(texto) as { data?: unknown };
      const d = j.data as Record<string, unknown> | unknown[] | undefined;
      if (Array.isArray(d)) {
        const jogos = d.flatMap((c) => ((c as { events?: unknown[] }).events ?? []) as { name?: string; startDate?: string; markets?: unknown[] }[]);
        resumo = { campeonatos: d.length, jogos: jogos.length, exemplos: jogos.slice(0, 3).map((e) => `${e.name} (${e.startDate}) mercados=${e.markets?.length ?? 0}`) };
      } else if (d && typeof d === "object") {
        const ev = d as { name?: string; markets?: { name?: string }[] };
        resumo = { jogo: ev.name, mercados: ev.markets?.length ?? 0, nomes: (ev.markets ?? []).slice(0, 8).map((m) => m.name) };
      }
    } catch { /* não é JSON */ }
    return { caminho, status: r.status, ms: Date.now() - inicio, tipo: r.headers.get("content-type"), resumo, cru: texto.slice(0, 600) };
  } catch (e) {
    return { caminho, status: 0, ms: Date.now() - inicio, erro: String(e) };
  }
}

export const Route = createFileRoute("/api/public/jobs/testar-velvet")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const falha = await authenticateCronRequest(request);
        if (falha) return falha;
        const evento = new URL(request.url).searchParams.get("evento") ?? "18487371";
        const corpo = await request.json().catch(() => ({})) as { itens?: { esporte: "futebol" | "nba"; jogo: string; hora?: string; mercado: string }[]; especiais?: number[] };
        const nj = corpo as { nbaJogo?: string; data?: string };
        if (nj.nbaJogo && nj.data) {
          const { carregarNBA, pontuacaoTimesNBA } = await import("@/lib/nba.server");
          const [jogos, times] = await Promise.all([carregarNBA(nj.data), pontuacaoTimesNBA()]);
          const j = jogos.find((x) => x.id === nj.nbaJogo);
          const rit = (n: string) => { const t = times.find((x) => x.nome === n); return t?.estilo ? `${t.estilo.ritmo} ${t.estilo.posses.toFixed(1)}` : "?"; };
          const lado = (t: NonNullable<typeof j>["casa"]) => ({ nome: t.nome, ritmo: rit(t.nome), media: t.historico?.geral, jogos: (t.historico?.partidas ?? []).slice(0, 12).map((p) => `${p.hora.slice(0, 10)} ${p.casa ? "vs" : "@"} ${p.adversario} (${rit(p.adversario)}) ${p.feitos}-${p.sofridos}`) });
          const tt = (n: string) => times.find((x) => x.nome === n);
          return Response.json(j ? { casa: lado(j.casa), fora: lado(j.fora), temporada: { casa: tt(j.casa.nome) && { media: tt(j.casa.nome)!.media, sofridos: tt(j.casa.nome)!.sofridos, estilo: tt(j.casa.nome)!.estilo }, fora: tt(j.fora.nome) && { media: tt(j.fora.nome)!.media, sofridos: tt(j.fora.nome)!.sofridos, estilo: tt(j.fora.nome)!.estilo } } } : { erro: "jogo não achado", ids: jogos.map((x) => `${x.id} ${x.fora.nome} @ ${x.casa.nome}`) });
        }
        const w1 = (corpo as { w1?: { esporte: "futebol" | "nba"; fixture?: number; jogo: string; mercado: string }[] }).w1;
        if (w1) {
          const { odds1winInterno } = await import("@/lib/odds-1win.server");
          const { oddsVelvetInterno } = await import("@/lib/odds-velvet.functions");
          const [w, v] = await Promise.all([odds1winInterno(w1), oddsVelvetInterno(w1)]);
          return Response.json(w1.map((i, n) => ({ ...i, w1: w[n], velvet: v[n] })));
        }
        const nd = (corpo as { nbaDia?: string }).nbaDia;
        if (nd) {
          const t0 = Date.now();
          try {
            const { carregarNBA } = await import("@/lib/nba.server");
            const j = await carregarNBA(nd);
            return Response.json({ ms: Date.now() - t0, jogos: j.length, nomes: j.map((x) => `${x.fora.nome} @ ${x.casa.nome}`) });
          } catch (e) { return Response.json({ ms: Date.now() - t0, erro: String(e) }); }
        }
        const lh = (corpo as { lucroHoje?: string }).lucroHoje;
        if (lh) {
          const { lucroHojeInterno } = await import("@/lib/lucro-hoje.functions");
          return Response.json(await lucroHojeInterno(lh));
        }
        const tgc = (corpo as { telegramCompleto?: string }).telegramCompleto;
        if (tgc) {
          const { enviadosTelegramDiaInterno } = await import("@/lib/telegram-tela.functions");
          return Response.json(await enviadosTelegramDiaInterno(tgc));
        }
        const tg = (corpo as { telegram?: string }).telegram;
        if (tg) {
          const { enviadosTelegramDiaInterno } = await import("@/lib/telegram-tela.functions");
          const r = await enviadosTelegramDiaInterno(tg);
          return Response.json({ enviados: r.enviados.length, pernas: r.enviados.flatMap((e) => e.palpite.pernas.map((x) => `${e.turno} | ${e.bloco} | ${x.esporte} | ${x.mercado} | ${x.resultado ?? "aguardando"}`)),
            futebolComGrafico: Object.entries(r.futebol).map(([id, f]) => `${id} ${f.casa}: ${f.ultimosCasa?.dez?.length ?? f.ultimosCasa?.jogos.length ?? 0} jogos, ${f.fora}: ${f.ultimosFora?.dez?.length ?? f.ultimosFora?.jogos.length ?? 0}${f.especiais ? `, especiais ${f.especiais.casa.length}/${f.especiais.fora.length}` : ""}`),
            nbaComGrafico: Object.entries(r.nba).map(([id, n]) => `${id} ${n.casa.nome} ${n.casa.historico.partidas.length} / ${n.fora.nome} ${n.fora.historico.partidas.length}`) });
        }
        if (corpo.especiais?.length) {
          const mod = await import("@/lib/palitos-especiais.functions");
          const r = await mod.palitosEspeciaisInterno(corpo.especiais.slice(0, 3));
          return Response.json({ r, erro: mod.ultimoErroEspeciais });
        }
        if (corpo.itens?.length) {
          const { oddsVelvetInterno } = await import("@/lib/odds-velvet.functions");
          const odds = await oddsVelvetInterno(corpo.itens.slice(0, 40));
          return Response.json({ itens: corpo.itens.slice(0, 40).map((i, n) => `${i.mercado} | velvet ${odds[n] ?? "-"}`) });
        }
        const data = new URL(request.url).searchParams.get("data");
        if (data) {
          // Confere a comparação com os palpites guardados do dia (Certeiras + Múltipla da esperança + IA do dia).
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: linhas } = await supabaseAdmin.from("analises_futebol_cache").select("chave, resposta").in("chave", [`dia4:${data}`, `mult3:${data}`, `ia-dia:${data}`]);
          const pernas: { esporte: "futebol" | "nba"; jogo: string; hora: string; mercado: string; odd: number }[] = [];
          const juntar = (v: unknown) => { if (Array.isArray(v)) v.forEach(juntar); else if (v && typeof v === "object") { const o = v as Record<string, unknown>; if (typeof o["mercado"] === "string" && typeof o["jogo"] === "string" && typeof o["odd"] === "number" && (o["esporte"] === "futebol" || o["esporte"] === "nba")) pernas.push({ esporte: o["esporte"], jogo: o["jogo"], hora: String(o["hora"] ?? ""), mercado: o["mercado"], odd: o["odd"] }); else Object.values(o).forEach(juntar); } };
          for (const l of linhas ?? []) juntar(l.resposta);
          const unicas = [...new Map(pernas.map((p) => [`${p.jogo}|${p.mercado}`, p])).values()].filter((p) => Date.parse(p.hora) > Date.now()).slice(0, 60);
          const { oddsVelvetInterno } = await import("@/lib/odds-velvet.functions");
          const odds = await oddsVelvetInterno(unicas);
          return Response.json({ total: unicas.length, achadas: odds.filter(Boolean).length, itens: unicas.map((p, i) => `${p.esporte} | ${p.jogo} | ${p.mercado} | 99play ${p.odd} | velvet ${odds[i] ?? "-"}`) });
        }
        const resultados = [await tentar("/events/upcoming"), await tentar(`/events/${encodeURIComponent(evento)}`)];
        return Response.json({ ok: resultados.every((r) => r.status === 200), resultados });
      },
    },
  },
});
