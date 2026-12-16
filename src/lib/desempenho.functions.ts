import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type { ItemDesempenho, LinhaDesempenho } from "./desempenho";

/**
 * Painel "O que está dando lucro" (pedido do usuário): lê o histórico conferido de cada seção do app e devolve uma
 * linha por seção (acerto × prometido, lucro e ROI com 1 unidade em cada). 10 minutos de cache. Seções que não
 * guardam histórico aparecem como "sem histórico".
 */
export const painelDesempenho = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ linhas: LinhaDesempenho[]; geradoEm: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const CHAVE = "painel-desempenho-v9";
    const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", CHAVE).maybeSingle();
    if (c && Date.now() - Date.parse(c.atualizado_em) < 10 * 60_000) return c.resposta as unknown as { linhas: LinhaDesempenho[]; geradoEm: string };
    const { linhaDesempenho, semHistorico, ordenarDesempenho } = await import("./desempenho");
    const { oddEstimadaNBA } = await import("./nba-multipla");
    // Data de cada palpite (dia de Brasília), para a visão "desde a versão nova" (16/12/2026).
    const dt = (o: unknown): string | undefined => {
      const x = o as { data?: string; hora?: string; pernas?: { hora?: string }[] };
      const h = x?.hora ?? x?.pernas?.[0]?.hora;
      return h ? new Date(h).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) : typeof x?.data === "string" ? x.data.slice(0, 10) : undefined;
    };
    const res = (r: string | null | undefined): boolean | null => (r === "ganhou" ? true : r === "perdeu" ? false : null);
    const falhou = (secao: string, esporte: "futebol" | "nba" | "ambos") => (e: unknown) => { console.error("Painel", secao, e); return [semHistorico(secao, esporte, "Não foi possível ler o histórico agora.")]; };
    // Cada seção tem 20 s; se passar, aparece "ainda conferindo" e o painel guarda só por 1 minuto (o agendador
    // `aquecer-estatisticas` deixa os históricos prontos, então na próxima abertura eles vêm do cache).
    let parcial = false;
    const comPrazo = <T,>(p: Promise<T>, secao: string, esporte: "futebol" | "nba" | "ambos"): Promise<T | LinhaDesempenho[]> =>
      Promise.race([p, new Promise<LinhaDesempenho[]>((ok) => setTimeout(() => { parcial = true; ok([semHistorico(secao, esporte, "Ainda conferindo o histórico: abra de novo em 1 minuto.")]); }, 20_000))]);

    const tarefas: Promise<LinhaDesempenho[]>[] = [
      // Futebol: lista EV+ (palpites guardados antes do jogo, com a odd da 99play).
      (async () => {
        const { handleAcertos } = await import("./acertos.server");
        const j = await (await handleAcertos()).json() as { detalhes?: { data?: string; itens?: { prob: number; ok: boolean; odd?: number }[] }[] };
        const itens: ItemDesempenho[] = (j.detalhes ?? []).flatMap((d) => (d.itens ?? []).map((x) => ({ data: d.data, prob: x.prob, ok: x.ok, odd: x.odd ?? null })));
        return [linhaDesempenho("Lista EV+ (futebol)", "futebol", itens)];
      })().catch(falhou("Lista EV+ (futebol)", "futebol")),
      // Certeiras do dia (futebol + NBA): simples e múltiplas.
      (async () => {
        const { carregarHistoricoDia } = await import("./palpites-dia.functions");
        const ps = (await carregarHistoricoDia()).dias.flatMap((d) => d.palpites);
        const it = (tipo: string) => ps.filter((p) => p.tipo === tipo).map((p) => ({ data: dt(p), prob: p.chance, ok: res(p.resultado), odd: p.odd }));
        return [linhaDesempenho("Certeiras do dia · simples", "futebol", it("simples")), linhaDesempenho("Certeiras do dia · múltiplas", "futebol", it("multipla"))];
      })().catch(falhou("Certeiras do dia", "futebol")),
      // Palpites que se repetem: todos e só os de 3+ lugares.
      (async () => {
        const { carregarHistoricoRepetidos } = await import("./palpites-dia.functions");
        const xs = (await carregarHistoricoRepetidos()).dias.flatMap((d) => d.itens);
        const it = (min: number) => xs.filter((x) => x.lugares >= min).map((x) => ({ data: dt(x), prob: x.chance, ok: res(x.resultado), odd: x.odd ?? null }));
        return [linhaDesempenho("Palpites que se repetem", "futebol", it(2)), linhaDesempenho("Palpites que se repetem · 3+ lugares", "futebol", it(3))];
      })().catch(falhou("Palpites que se repetem", "futebol")),
      // NBA: totais (principal e variação), com a odd real da 99play.
      (async () => {
        const { carregarHistoricoPalpitesNBA } = await import("./nba-palpites.functions");
        const ps = await carregarHistoricoPalpitesNBA();
        const it = (tipo: "principal" | "variacao") => ps.filter((p) => (p.tipo ?? "principal") === tipo).map((p) => ({ data: dt(p), prob: p.prob, ok: p.devolucao ? null : p.ok ?? null, odd: p.odd }));
        return [linhaDesempenho("NBA · total de pontos (linha principal)", "nba", it("principal")), linhaDesempenho("NBA · total de pontos (variação)", "nba", it("variacao"))];
      })().catch(falhou("NBA · totais", "nba")),
      // NBA: jogadores, Forma, múltiplas (odds de jogador estimadas pela chance).
      (async () => {
        const { historicoJogadoresNBA, historicoMultiplasNBA } = await import("./nba-jogadores.server");
        const [jog, forma, mult, odd50] = await Promise.all([historicoJogadoresNBA(), historicoJogadoresNBA("nba-forma:"), historicoMultiplasNBA(), historicoMultiplasNBA("nba-odd50:")]);
        const pj = (xs: typeof jog) => xs.map((p) => ({ data: dt(p), prob: p.prob, ok: p.devolucao ? null : p.ok ?? null, odd: (p as { oddEstimada?: number }).oddEstimada ?? oddEstimadaNBA(p.prob) }));
        const pm = (xs: typeof mult) => xs.map((m) => ({ data: dt(m), prob: m.chance, ok: m.devolucao ? null : m.ok ?? null, odd: m.oddEstimada }));
        return [linhaDesempenho("NBA · mercados de jogadores", "nba", pj(jog), true), linhaDesempenho("NBA · Forma no último jogo", "nba", pj(forma), true),
          linhaDesempenho("NBA · Múltipla do dia (jogadores)", "nba", pm(mult), true), linhaDesempenho("NBA · Múltipla odd ~50", "nba", pm(odd50), true)];
      })().catch(falhou("NBA · jogadores", "nba")),
      (async () => {
        const { historicoCombinadasNBA } = await import("./nba-combinada.server");
        const ms = await historicoCombinadasNBA();
        return [linhaDesempenho("NBA · Múltipla combinada", "nba", ms.map((m) => ({ data: dt(m), prob: m.chance, ok: m.devolucao ? null : m.ok ?? null, odd: m.odd })), true)];
      })().catch(falhou("NBA · Múltipla combinada", "nba")),
    ];
    tarefas.push((async () => {
      const { carregarHistoricoPinnacle } = await import("./palpites-dia.functions");
      const xs = (await carregarHistoricoPinnacle()).dias.flatMap((d) => d.itens);
      const it = (e: "futebol" | "nba") => xs.filter((x) => x.esporte === e).map((x) => ({ data: dt(x), prob: x.chance, ok: res(x.resultado), odd: x.odd }));
      return [linhaDesempenho("Valor pela Pinnacle (futebol)", "futebol", it("futebol")), linhaDesempenho("Valor pela Pinnacle (NBA)", "nba", it("nba"))];
    })().catch(falhou("Valor pela Pinnacle", "futebol")));
    tarefas.push((async () => {
      const [{ carregarHistoricoCalculadora }, { chanceMaisNBA }] = await Promise.all([import("./nba-calculadora.functions"), import("./nba-pontuacao")]);
      const xs = await carregarHistoricoCalculadora();
      return [linhaDesempenho("NBA · Calculadora (lado na linha da 99play)", "nba", xs.filter((p) => p.linha !== undefined).map((p) => ({ data: dt(p), prob: p.chance ?? 50, ok: p.devolucao ? null : p.ok ?? null, odd: p.odd ?? null }))),
        linhaDesempenho("NBA · IA da calculadora", "nba", xs.filter((p) => p.ia).map((p) => { const mais = chanceMaisNBA(p.ia!.total, p.desvio, p.ia!.linha); return { data: dt(p), prob: p.ia!.lado === "mais" ? mais : 100 - mais, ok: p.iaOk ?? null, odd: p.ia!.odd ?? null }; }))];
    })().catch(falhou("NBA · Calculadora", "nba")));
    tarefas.push((async () => {
      const { carregarHistoricoIADia } = await import("./palpites-dia.functions");
      const ps = (await carregarHistoricoIADia()).palpites;
      const it = (e: "futebol" | "nba") => ps.filter((x) => x.esporte === e).map((x) => ({ data: dt(x), prob: x.chance, ok: res(x.resultado), odd: x.odd }));
      return [linhaDesempenho("Palpites da IA do dia (futebol)", "futebol", it("futebol")), linhaDesempenho("Palpites da IA do dia (NBA)", "nba", it("nba"))];
    })().catch(falhou("Palpites da IA do dia", "futebol")));
    tarefas.push((async () => {
      const { carregarHistoricoMelhoresMercados } = await import("./palpites-dia.functions");
      const xs = (await carregarHistoricoMelhoresMercados()).dias.flatMap((d) => d.itens);
      return [linhaDesempenho("Melhores mercados do dia (futebol)", "futebol", xs.map((x) => ({ data: dt(x), prob: x.chance, ok: res(x.resultado), odd: x.odd })))];
    })().catch(falhou("Melhores mercados do dia (futebol)", "futebol")));
    tarefas.push((async () => {
      const { carregarHistoricoPanorama } = await import("./palpites-dia.functions");
      const xs = (await carregarHistoricoPanorama()).dias.flatMap((d) => d.itens);
      return [linhaDesempenho("Panorama da partida (IA)", "futebol", xs.map((x) => ({ data: dt(x), prob: x.chance, ok: res(x.resultado), odd: x.odd ?? null })))];
    })().catch(falhou("Panorama da partida (IA)", "futebol")));
    tarefas.push((async () => {
      const { carregarHistoricoPanoramaNBA } = await import("./palpites-dia.functions");
      const xs = (await carregarHistoricoPanoramaNBA()).dias.flatMap((d) => d.itens);
      return [linhaDesempenho("Panorama da partida (IA)", "nba", xs.map((x) => ({ data: dt(x), prob: x.chance, ok: res(x.resultado), odd: x.odd ?? null })))];
    })().catch(falhou("Panorama da partida (IA)", "nba")));
    tarefas.push((async () => {
      const { carregarHistoricoTop8 } = await import("./palpites-dia.functions");
      const [f, n] = await Promise.all([carregarHistoricoTop8("futebol"), carregarHistoricoTop8("nba")]);
      const it = (h: typeof f) => h.dias.flatMap((d) => d.itens).map((x) => ({ data: dt(x), prob: x.chance, ok: res(x.resultado), odd: x.odd ?? null }));
      return [linhaDesempenho("As 8 mais favoráveis dos panoramas", "futebol", it(f)), linhaDesempenho("As 8 mais favoráveis dos panoramas", "nba", it(n))];
    })().catch(falhou("As 8 mais favoráveis dos panoramas", "futebol")));
    tarefas.push((async () => {
      const { carregarHistoricoTres } = await import("./palpites-dia.functions");
      const h = await carregarHistoricoTres();
      return [linhaDesempenho("💰 Múltipla da esperança (3 de odd 1,75+)", "ambos", h.dias.flatMap((d) => d.multiplas).map((m) => ({ data: dt(m), prob: m.chance, ok: res(m.resultado), odd: m.odd }))),
        linhaDesempenho("🚀 Múltipla odd 7,5+ (3 jogos)", "ambos", h.dias.flatMap((d) => d.alta ? [d.alta] : []).map((m) => ({ data: dt(m), prob: m.chance, ok: res(m.resultado), odd: m.odd }))),
        linhaDesempenho("📈 Múltipla odd 7,5+ só pelas odds", "ambos", h.dias.flatMap((d) => d.altaOdds ? [d.altaOdds] : []).map((m) => ({ data: dt(m), prob: m.chance, ok: res(m.resultado), odd: m.odd }))),
        // Cobertura (16/12/2026): principal e espelho como duas apostas de 1 unidade no mesmo dia.
        linhaDesempenho("🪞 7,5+ com espelho (as duas apostas)", "ambos", h.dias.flatMap((d) => d.alta && d.espelho ? [d.alta, d.espelho] : []).map((m) => ({ data: dt(m), prob: m.chance, ok: res(m.resultado), odd: m.odd })))];
    })().catch(falhou("💰 Múltipla da esperança (3 de odd 1,75+)", "ambos")));
    tarefas.push((async () => {
      const { carregarHistoricoTelegram } = await import("./palpites-dia.functions");
      const xs = (await carregarHistoricoTelegram()).itens;
      const it = (f: (b: string) => boolean) => xs.filter((x) => f(x.bloco)).map((x) => ({ data: x.data, prob: x.palpite.chance, ok: res(x.palpite.resultado), odd: x.palpite.odd || null }));
      const blocos = [...new Set(xs.map((x) => x.bloco))];
      return [linhaDesempenho("📲 Enviados no Telegram (tudo)", "ambos", it(() => true)), ...blocos.map((b) => linhaDesempenho(`📲 Telegram · ${b}`, "ambos", it((x) => x === b)))];
    })().catch(falhou("📲 Enviados no Telegram", "ambos")));
    const nomes = ["Lista EV+ (futebol)", "Certeiras do dia", "Palpites que se repetem", "NBA · totais", "NBA · jogadores", "NBA · Múltipla combinada", "Valor pela Pinnacle", "NBA · Calculadora", "Palpites da IA do dia", "Melhores mercados do dia (futebol)", "Panorama da partida (IA)", "Panorama da partida (IA) · NBA", "As 8 mais favoráveis dos panoramas", "💰 Múltipla da esperança", "📲 Enviados no Telegram"];
    const linhas = (await Promise.all(tarefas.map((t, i) => comPrazo(t, nomes[i] ?? "Seção", "ambos")))).flat() as LinhaDesempenho[];
    linhas.push(
      semHistorico("Múltipla odd 3 a 5", "futebol", "Não guarda histórico."),
      semHistorico("NBA · Cruzamento dos jogadores", "nba", "Não guarda histórico."),
    );
    const out = { linhas: ordenarDesempenho(linhas), geradoEm: new Date().toISOString() };
    // Parcial: grava com data antiga para valer só ~1 minuto (o cache dura 10).
    await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: CHAVE, resposta: out as unknown as Json, atualizado_em: new Date(Date.now() - (parcial ? 9 * 60_000 : 0)).toISOString() });
    return out;
  });
