import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type { PalpiteCalculadoraConferido, PalpiteCalculadoraNBA } from "./nba-pontuacao";

/**
 * "Acerto da calculadora" (pedido do usuário): para cada jogo da NBA da data que ainda não começou, calcula o total
 * esperado pela calculadora (ritmo + eficiência) e o lado indicado na linha principal da 99play, e guarda uma vez
 * antes do jogo (`nba-calc:{espnId}`, o primeiro vale). Devolve os palpites do dia para a aba Pontuação.
 */
export const calculadoraDoDiaNBA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .handler(({ data }) => calcularDoDiaNBA(data));

/** Calcula e guarda os palpites da calculadora de uma data (também chamado pela tarefa de hora em hora da NBA). */
export async function calcularDoDiaNBA(data: { data: string }): Promise<{ palpites: PalpiteCalculadoraNBA[] }> {
    const [{ carregarNBA, pontuacaoTimesNBA }, { carregarTotaisNBA99 }, { projecaoJogoNBA, projecaoRecenteNBA, projecaoCompletaNBA, palpiteCalculadora }, { mesmoTime }, { supabaseAdmin }] = await Promise.all([
      import("./nba.server"), import("./odds-99play-nba.functions"), import("./nba-pontuacao"), import("./odds-99play"), import("@/integrations/supabase/client.server"),
    ]);
    const jogos = (await carregarNBA(data.data)).filter((j) => !j.encerrado && Date.parse(j.hora) > Date.now());
    if (!jogos.length) return { palpites: [] };
    const [times, t, mt] = await Promise.all([pontuacaoTimesNBA(), carregarTotaisNBA99().catch(() => null), carregarModeloTemporadaNBA().catch((e: unknown) => { console.error("Modelo da temporada NBA", e); return null; })]);
    const { preverTemporada } = await import("./nba-retroteste");
    const totais = t && "totais" in t ? t.totais : [];
    const palpites: PalpiteCalculadoraNBA[] = [];
    // Desfalques de cada jogo (em paralelo, até 25 s cada; sem resposta, conta sem desfalques).
    const { desfalquesCalcNBA } = await import("./nba-jogadores.server");
    const limite = <T,>(p: Promise<T>) => Promise.race([p, new Promise<null>((ok) => setTimeout(() => ok(null), 25_000))]).catch(() => null);
    const des = await Promise.all(jogos.map((j) => j.casa.id && j.fora.id ? limite(desfalquesCalcNBA(j.casa.id, j.fora.id, j.hora)) : Promise.resolve(null)));
    for (const [i, j] of jogos.entries()) {
      const casa = times.find((x) => x.id === j.casa.id), fora = times.find((x) => x.id === j.fora.id);
      if (!casa || !fora) continue;
      const d = des[i];
      const proj = projecaoJogoNBA(casa, fora, times, undefined, undefined, undefined, d ? { casa: d.casa.perda, fora: d.fora.perda } : undefined);
      if (!proj) continue;
      const tt = totais.find((o) => (mesmoTime(o.casa, j.casa.nome) && mesmoTime(o.fora, j.fora.nome)) || (mesmoTime(o.casa, j.fora.nome) && mesmoTime(o.fora, j.casa.nome)));
      // Teste A/B (15/12/2026): a mesma conta com a fase recente, guardada junto para comparar o erro depois.
      const rec = projecaoRecenteNBA(proj, casa, fora);
      // Versão completa (15/12/2026): casa/fora, cansaço, confronto direto e movimento da linha desde a primeira leitura.
      const { data: guardado } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", `nba-calc:${j.id}`).maybeSingle();
      const g = guardado?.resposta as unknown as PalpiteCalculadoraNBA | null;
      const abertura = g?.linhaAbertura ?? g?.linha ?? tt?.linha;
      const comp = projecaoCompletaNBA(proj, casa, fora, j.hora, { abertura, atual: tt?.linha });
      // Desde 16/12/2026 (pedido do usuário) o palpite usa a conta que aprende com as temporadas: a conta normal fica em
      // `normal` (prevê pontos a menos, de 8 a 15 por jogo) e a variação é a real medida no teste do modelo.
      const pv = mt?.modelo && j.casa.id && j.fora.id ? preverTemporada(mt.modelo, mt.jogos, j.casa.id, j.fora.id, j.hora, mt.temporada) : null;
      const base = pv && mt?.modelo ? { esperado: pv.total, desvio: mt.modelo.desvio, base: "aprendida" as const } : { esperado: proj.total, desvio: proj.desvio };
      palpites.push(palpiteCalculadora({ id: j.id, data: data.data, hora: j.hora, jogo: `${j.fora.nome} @ ${j.casa.nome}`, ...base, normal: proj.total,
        pontosCasa: proj.pontosCasa, pontosFora: proj.pontosFora, ...(rec ? { recente: { esperado: rec.total, casa: rec.pontosCasa, fora: rec.pontosFora } } : {}),
        completa: { esperado: comp.total, casa: comp.pontosCasa, fora: comp.pontosFora, ajustes: comp.ajustes }, ...(abertura !== undefined ? { linhaAbertura: abertura } : {}),
        // Conta que aprende com as temporadas (16/12/2026): pesos tirados dos jogos desta temporada e da anterior.
        ...(pv && mt?.modelo ? { aprendida: { esperado: pv.total, jogos: mt.modelo.jogos } } : {}),
        ...(d && (d.casa.perda || d.fora.perda) ? { desfalques: { casa: d.casa.perda, fora: d.fora.perda, nomes: [...d.casa.lista, ...d.fora.lista].map((x) => `${x.nome} (${x.status}, −${String(x.perda).replace(".", ",")})`) } } : {}) },
        tt ? { linha: tt.linha, mais: tt.mais, menos: tt.menos } : undefined, tt?.variacoes ?? []));
    }
    // Guarda cada jogo uma vez, antes do início (o primeiro vale; sem linha da casa ainda, pode ganhar a linha depois).
    for (const p of palpites) {
      const chave = `nba-calc:${p.id}`;
      const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", chave).maybeSingle();
      const antes = c?.resposta as unknown as PalpiteCalculadoraNBA | null;
      // Guardado antes da troca para a conta que aprende (16/12/2026) e o jogo ainda não começou: passa a valer a nova
      // conta (lado, linha e chance), mantendo a linha de abertura e a análise da IA.
      if (antes && antes.base !== "aprendida" && p.base === "aprendida") {
        const novo = { ...p, ...(antes.linhaAbertura !== undefined ? { linhaAbertura: antes.linhaAbertura } : {}), ...(antes.ia ? { ia: antes.ia } : {}) };
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: novo as unknown as Json, atualizado_em: new Date().toISOString() });
        continue;
      }
      // Versão completa e linha de abertura: atualizadas a cada cálculo até o jogo começar, sem mudar o resto do que já valia.
      if (antes && p.completa) {
        const novo = { ...antes, completa: p.completa, ...(p.aprendida ? { aprendida: p.aprendida } : {}), ...(antes.linhaAbertura === undefined && p.linhaAbertura !== undefined ? { linhaAbertura: p.linhaAbertura } : {}),
          ...(!antes.recente && p.recente ? { pontosCasa: p.pontosCasa, pontosFora: p.pontosFora, recente: p.recente } : {}),
          ...(antes.linha === undefined && p.linha !== undefined ? { ...p, esperado: antes.esperado, desvio: antes.desvio, completa: p.completa, ...(antes.ia ? { ia: antes.ia } : {}) } : {}) };
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: novo as unknown as Json, atualizado_em: new Date().toISOString() });
        continue;
      }
      // Guardado antes do teste A/B: ganha só as contas novas (pontos por time e fase recente), sem mudar o que já valia.
      if (antes && !antes.recente && p.recente) {
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, atualizado_em: new Date().toISOString(),
          resposta: { ...antes, pontosCasa: p.pontosCasa, pontosFora: p.pontosFora, recente: p.recente, ...(antes.linha === undefined && p.linha !== undefined ? { ...p, esperado: antes.esperado, desvio: antes.desvio } : {}) } as unknown as Json });
        continue;
      }
      if (antes && (antes.linha !== undefined || p.linha === undefined)) continue;
      await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: p as unknown as Json, atualizado_em: new Date().toISOString() });
    }
    return { palpites };
}

/** Desfalques dos dois times escolhidos na calculadora (jogo de hoje ou dos próximos 2 dias). */
export const desfalquesCalculadoraNBA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ casaId: z.string().regex(/^\d+$/), foraId: z.string().regex(/^\d+$/) }))
  .handler(async ({ data }) => {
    const { desfalquesCalcNBA } = await import("./nba-jogadores.server");
    return desfalquesCalcNBA(data.casaId, data.foraId, new Date().toISOString());
  });

/** Histórico da calculadora conferido com o total final da ESPN (datas dos EUA e de Brasília). */
export const historicoCalculadoraNBA = createServerFn({ method: "GET" }).handler(async (): Promise<PalpiteCalculadoraConferido[]> => carregarHistoricoCalculadora());

export async function carregarHistoricoCalculadora(): Promise<PalpiteCalculadoraConferido[]> {
  const [{ supabaseAdmin }, { totaisFinaisNBA, pontosFinaisNBA }, { datasPlacarNBA }, { conferirCalculadora }] = await Promise.all([
    import("@/integrations/supabase/client.server"), import("./nba.server"), import("./nba-historico"), import("./nba-pontuacao"),
  ]);
  const lista: PalpiteCalculadoraNBA[] = [];
  for (let inicio = 0; inicio < 50_000; inicio += 1000) {
    const { data, error } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "nba-calc:%").order("chave").range(inicio, inicio + 999);
    if (error) throw new Error("Não foi possível carregar o histórico da calculadora.");
    lista.push(...(data ?? []).map((r) => r.resposta as unknown as PalpiteCalculadoraNBA));
    if (!data || data.length < 1000) break;
  }
  const datas = [...new Set(lista.filter((p) => Date.parse(p.hora) < Date.now()).flatMap((p) => [p.data, ...datasPlacarNBA(p.hora)]))];
  const totais: Record<string, number> = {};
  const porTime: Record<string, { casa: number; fora: number }> = {};
  for (const d of datas) {
    Object.assign(totais, await totaisFinaisNBA(d).catch(() => ({})));
    Object.assign(porTime, await pontosFinaisNBA(d).catch(() => ({})));
  }
  return lista.map((p) => (totais[p.id] === undefined ? p : { ...conferirCalculadora(p, totais[p.id]!), ...(porTime[p.id] ? { pontosFinais: porTime[p.id] } : {}) })).sort((a, b) => b.hora.localeCompare(a.hora));
}

/** Pesos da conta que aprende, refeitos a cada 30 minutos a partir do histórico conferido (`nba-calc-modelo-v1`). */
export async function carregarModeloCalculadora(): Promise<import("./nba-pontuacao").ModeloCalculadoraNBA> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const CHAVE = "nba-calc-modelo-v1";
  const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", CHAVE).maybeSingle();
  if (c && Date.now() - Date.parse(c.atualizado_em) < 30 * 60_000) return c.resposta as unknown as import("./nba-pontuacao").ModeloCalculadoraNBA;
  const { modeloAprendidoNBA } = await import("./nba-pontuacao");
  const m = modeloAprendidoNBA(await carregarHistoricoCalculadora());
  await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: CHAVE, resposta: m as unknown as Json, atualizado_em: new Date().toISOString() });
  return m;
}

const INSTRUCOES_IA_CALC = `Você é um analista de totais de pontos da NBA. Recebe, para UM jogo, as contas da calculadora do app
(conta normal pela temporada com desfalques; fase recente dos últimos 10 jogos; versão completa com casa/fora, cansaço,
confronto direto e movimento da linha; e a conta que aprende com esta temporada e a anterior, com o erro dela em jogos que não viu),
a variação esperada, os desfalques, as linhas da 99play com as odds e o histórico de erro de cada versão.
Decida o total de pontos mais provável e o melhor lado numa das linhas enviadas (só linhas com odd 1,40 ou mais).
Pese mais a versão que vem errando menos no histórico; com poucos jogos conferidos, não confie muito em nenhuma.
Quando a linha da casa estiver muito longe das contas do app, desconfie do app (o mercado costuma saber de algo).
Use só os números enviados. Responda APENAS com JSON:
{"total": número, "lado": "mais" | "menos", "linha": uma das linhas enviadas, "confianca": "alta" | "media" | "baixa", "motivo": "até 2 frases em português"}`;

/**
 * IA da calculadora (pedido do usuário em 16/12/2026): para cada jogo guardado em `nba-calc:{id}` que começa entre
 * 30 minutos e 3 horas e ainda não tem IA, manda as contas, as linhas da 99play e o histórico de erro para a IA e guarda
 * o total, o lado e a linha que ela escolheu (uma vez por jogo). Chamada pela tarefa de hora em hora da NBA.
 */
export async function gerarIACalculadoraNBA(max = 15): Promise<{ candidatos: number; gerados: number; falhas: string[] }> {
  const [{ supabaseAdmin }, lib, { carregarTotaisNBA99 }, { mesmoTime }] = await Promise.all([
    import("@/integrations/supabase/client.server"), import("./nba-pontuacao"), import("./odds-99play-nba.functions"), import("./odds-99play"),
  ]);
  const agora = Date.now();
  const { data: rows } = await supabaseAdmin.from("analises_futebol_cache").select("chave, resposta").like("chave", "nba-calc:%")
    .gte("atualizado_em", new Date(agora - 3 * 86_400_000).toISOString());
  const pend = (rows ?? []).map((r) => r.resposta as unknown as PalpiteCalculadoraNBA)
    .filter((p) => p && !p.ia && Date.parse(p.hora) > agora + 30 * 60_000 && Date.parse(p.hora) <= agora + 3 * 3600_000).slice(0, max);
  if (!pend.length) return { candidatos: 0, gerados: 0, falhas: [] };
  const { data: bloqueio } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", "gateway-bloqueado").maybeSingle();
  if (bloqueio) return { candidatos: pend.length, gerados: 0, falhas: ["IA bloqueada"] };
  const config = (await import("./ai/config.server.ts")).configIA();
  if (!config) return { candidatos: pend.length, gerados: 0, falhas: ["IA não configurada"] };
  const [t, hist, mt] = await Promise.all([carregarTotaisNBA99().catch(() => null), carregarHistoricoCalculadora().catch(() => []), carregarModeloTemporadaNBA().catch(() => null)]);
  const modelo = mt?.modelo ?? null;
  const totais = t && "totais" in t ? t.totais : [];
  const resumo = lib.resumoCalculadora(hist);
  const historicoErro = { jogosConferidos: resumo.jogos, erroMedioNormal: resumo.erroMedio, ...resumo.comparacao,
    ...(modelo ? { contaQueAprende: { jogosDeTreino: modelo.jogos, testeEmJogosQueNaoViu: modelo.teste, variacaoReal: modelo.desvio } } : {}) };
  const { createTextCall } = await import("./ai/responses.server.ts");
  let gerados = 0;
  const falhas: string[] = [];
  const fila = [...pend];
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let p = fila.shift(); p; p = fila.shift()) {
      try {
        const [fora, casa] = p.jogo.split(" @ ");
        const tt = totais.find((o) => mesmoTime(o.casa, casa ?? "") && mesmoTime(o.fora, fora ?? ""));
        const linhas = tt ? [{ linha: tt.linha, mais: tt.mais, menos: tt.menos }, ...(tt.variacoes ?? [])].filter((l) => !Number.isInteger(l.linha) && (l.mais >= 1.4 || l.menos >= 1.4)) : [];
        if (!linhas.length) { falhas.push(`${p.jogo}: sem linhas da 99play`); continue; }
        const contexto = {
          jogo: p.jogo, hora: p.hora,
          contas: { usadaNoPalpite: p.base === "aprendida" ? "conta que aprende" : "conta normal", normal: p.normal ?? p.esperado, pontosCasa: p.pontosCasa, pontosFora: p.pontosFora, faseRecente: p.recente?.esperado ?? null,
            completa: p.completa ? { total: p.completa.esperado, ajustes: p.completa.ajustes } : null, contaQueAprende: p.aprendida ?? null },
          // Aviso: a conta normal vem prevendo de 8 a 15 pontos a menos que a conta que aprende e a linha da casa.
          variacao: p.desvio, desfalques: p.desfalques ?? null,
          linhaPrincipal99: tt!.linha, linhaAbertura99: p.linhaAbertura ?? null,
          linhas99: linhas.map((l) => ({ linha: l.linha, oddMais: l.mais, oddMenos: l.menos, chanceMaisPelaContaUsada: lib.chanceMaisNBA(p.esperado, p.desvio, l.linha) })),
          historicoErro,
        };
        const result = createTextCall(new Request("https://craque-ia.internal/ia-calc"), config, [{ role: "user", content: JSON.stringify(contexto) }], INSTRUCOES_IA_CALC);
        const lido = lib.lerIACalculadora((await result.text).trim(), linhas);
        if (!lido) { falhas.push(`${p.jogo}: resposta inválida`); continue; }
        const chave = `nba-calc:${p.id}`;
        const { data: atual } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", chave).maybeSingle();
        const base = (atual?.resposta as unknown as PalpiteCalculadoraNBA | null) ?? p;
        if (base.ia) continue;
        await supabaseAdmin.from("analises_futebol_cache").upsert({ chave, resposta: { ...base, ia: { ...lido, geradoEm: new Date().toISOString() } } as unknown as Json, atualizado_em: new Date().toISOString() });
        gerados++;
      } catch (e) {
        const msg = String(e);
        falhas.push(`${p.jogo}: ${msg.slice(0, 120)}`);
        if (/crédito|credit|quota|401|403|429|bloque/i.test(msg)) fila.length = 0;
      }
    }
  }));
  return { candidatos: pend.length, gerados, falhas };
}

/**
 * Conta que aprende com as temporadas: pesos refeitos a cada 12 h (`nba-modelo-temporada-v1`) com os jogos desta
 * temporada e da anterior; devolve também os jogos da temporada atual para prever os de hoje.
 */
export async function carregarModeloTemporadaNBA(): Promise<{ modelo: import("./nba-retroteste").ModeloTemporadaNBA | null; jogos: import("./nba-retroteste").JogoHist[]; temporada: number }> {
  const [{ supabaseAdmin }, { jogosTemporadasNBA }, { treinarModeloTemporada }] = await Promise.all([
    import("@/integrations/supabase/client.server"), import("./nba.server"), import("./nba-retroteste"),
  ]);
  const { jogos, temporada } = await jogosTemporadasNBA();
  const CHAVE = "nba-modelo-temporada-v1";
  const { data: c } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", CHAVE).maybeSingle();
  if (c && Date.now() - Date.parse(c.atualizado_em) < 12 * 3600_000) return { modelo: c.resposta as unknown as import("./nba-retroteste").ModeloTemporadaNBA, jogos, temporada };
  const modelo = treinarModeloTemporada(jogos);
  if (modelo) await supabaseAdmin.from("analises_futebol_cache").upsert({ chave: CHAVE, resposta: modelo as unknown as Json, atualizado_em: new Date().toISOString() });
  return { modelo, jogos, temporada };
}

/** Pesos e teste da conta que aprende com as temporadas (sem os jogos), para a página de acerto. */
export const modeloTemporadaNBA = createServerFn({ method: "GET" }).handler(async () => {
  const r = await carregarModeloTemporadaNBA().catch(() => null);
  return r?.modelo ?? null;
});

let modeloMemo: { expira: number; valor: ReturnType<typeof carregarModeloTemporadaNBA> } | null = null;
/**
 * Projeção da calculadora corrigida pela conta que aprende com as temporadas (16/12/2026), para Certeiras, Múltipla
 * combinada e Panorama da NBA. Sem modelo ou sem jogos suficientes, devolve a conta normal.
 */
export async function projecaoNBACorrigida(proj: import("./nba-pontuacao").ProjecaoJogoNBA, casaId: string, foraId: string, hora: string): Promise<import("./nba-pontuacao").ProjecaoJogoNBA> {
  if (!modeloMemo || modeloMemo.expira < Date.now()) modeloMemo = { expira: Date.now() + 10 * 60_000, valor: carregarModeloTemporadaNBA() };
  const mt = await modeloMemo.valor.catch(() => null);
  if (!mt?.modelo) return proj;
  const [{ preverTemporada }, { corrigirProjecaoNBA }] = await Promise.all([import("./nba-retroteste"), import("./nba-pontuacao")]);
  const pv = preverTemporada(mt.modelo, mt.jogos, casaId, foraId, hora, mt.temporada);
  return pv ? corrigirProjecaoNBA(proj, pv.total, mt.modelo.desvio) : proj;
}
