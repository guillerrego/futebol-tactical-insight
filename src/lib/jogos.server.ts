import { calcularMercados } from "./mercados";
import { ajustarMercadoPorConfronto, pilaresFutebol, type AjustePilares, type Pilar } from "./pilares-futebol";
import { golsNoventa, FOI_PRORROGACAO, type FixtureGols } from "./gols-90";
import { oddsMercados } from "./odds";
import { mercadosPrincipais, previsaoGols } from "./principais";
import { IDS as LIGAS, salvarResultados, buscarUltimos, ultimosDosTimes } from "./ultimos.server";
import { ligaCoberta, PAIS_PT, primeiraSulAmericana } from "./ligas-sulamericanas";
import { ajusteElo, ajusteXg, ELO_JOGOS_MIN, XG_JOGOS_MIN, type EloTime } from "./forca-futebol";
import { eloFutebol, xgDosTimes } from "./forca-futebol.server";
import { programacaoValida, dataPermitidaNaFonte } from "./cache-programacao";
import { ErroFonte, mensagemErroFonte, emLotes, naoComecou, dadosIncompletos } from "./fonte-futebol";

const IDS = LIGAS;
// Muda quando a cobertura de campeonatos muda, para renovar também as listas já guardadas.
const COBERTURA_V = 10;

type Fx = { fixture: { id: number; date: string; status: { short: string } };
  league: { id: number; name: string; logo: string; country?: string; season?: number; round?: string };
  teams: { home: { id: number; name: string; logo: string }; away: { id: number; name: string; logo: string } };
  goals: { home: number | null; away: number | null } };

export async function handleJogos(request: Request, forcar = false, atualizarFonte = true) {
  const key = process.env["API_FOOTBALL_KEY"];
  if (atualizarFonte && !key) return Response.json({ erro: "Estatísticas não configuradas." }, { status: 500 });
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const data = new URL(request.url).searchParams.get("data") ?? hoje;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return Response.json({ erro: "Data inválida." }, { status: 400 });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (!atualizarFonte) {
    const { data: rows, error } = await supabaseAdmin.from("previsoes").select("payload").eq("data", data);
    if (error) return Response.json({ erro: "Não foi possível ler os jogos guardados." }, { status: 500 });
    const jogos = (rows ?? []).map((r) => r.payload as any).sort((a, b) => String(a.hora ?? "").localeCompare(String(b.hora ?? "")));
    return Response.json({ data, jogos, salvo: true, aviso: "Dados guardados. Entre na sua conta para atualizar a fonte." });
  }
  if (!key) return Response.json({ erro: "Estatísticas não configuradas." }, { status: 500 });
  // Falhas da fonte viram erro (antes uma resposta com `errors` passava como "nenhum jogo").
  // Todas as consultas passam pelo controle de ritmo (ritmo-api-futebol.server.ts), que espaça e espera o limite por minuto.
  const api = async (path: string): Promise<{ response: any[]; errors: unknown }> => {
    const { consultarApiFutebol, LimitePorMinuto } = await import("./ritmo-api-futebol.server");
    const { status, corpo } = await consultarApiFutebol(path).catch((e) => {
      if (e instanceof LimitePorMinuto) throw new ErroFonte(e.message, true);
      throw e;
    }) as { status: number; corpo: { response?: any[]; errors?: unknown } | null };
    const msg = mensagemErroFonte(status, corpo?.errors) ?? (Array.isArray(corpo?.response) ? null : "Resposta inválida da API-Football.");
    if (msg) throw new ErroFonte(msg, msg.includes("por minuto"));
    return corpo as { response: any[]; errors: unknown };
  };
  const comUltimos = async (jogos: any[], buscar = false) => {
    const ids = jogos.flatMap((j) => [j.casaId, j.foraId]);
    if (buscar) await buscarUltimos(supabaseAdmin, api, ids).catch((e) => console.error("Últimos", e));
    let u = await ultimosDosTimes(supabaseAdmin, ids);
    // Times com menos de 7 jogos salvos: busca o histórico também quando a lista veio do cache.
    const incompletos = ids.filter((id) => id && (u[id]?.jogos.length ?? 0) < 7);
    if (incompletos.length) {
      await buscarUltimos(supabaseAdmin, api, incompletos).catch((e) => console.error("Últimos", e));
      u = await ultimosDosTimes(supabaseAdmin, ids);
    }
    return jogos.map((j) => ({ ...j, ultimosCasa: u[j.casaId], ultimosFora: u[j.foraId],
      ...(() => {
        const e = { casa: j.casa, fora: j.fora, lc: j.lc ?? 0, lf: j.lf ?? 0, ultCasa: u[j.casaId], ultFora: u[j.foraId],
          desfCasa: j.desfalques?.casa?.length ?? 0, desfFora: j.desfalques?.fora?.length ?? 0 };
        return { principais: mercadosPrincipais(e), previsaoGols: previsaoGols(e), dadosIncompletos: dadosIncompletos(j) };
      })() }));
  };
  // Guarda os palpites principais (85%+) e a previsão de gols, para medir acertos depois.
  const salvarPalpites = async (lista: any[]) => {
    const rows = lista.map(({ ultimosCasa, ultimosFora, ...j }) => ({ fixture_id: j.id, data: String(j.hora).slice(0, 10) || data,
      liga: j.liga, casa: j.casa, fora: j.fora, hora: j.hora,
      payload: { ...j, palpites: j.principais ?? [] } as any }));
    const { error } = await supabaseAdmin.from("previsoes").upsert(rows.map((r) => ({ ...r, data })));
    if (error) console.error("Erro ao salvar palpites", error.message);
  };
  const { data: salvos } = await supabaseAdmin
    .from("previsoes").select("payload, atualizado_em").eq("data", data);
  if (salvos?.length) {
    const antigo = Math.min(...salvos.map((r) => new Date(r.atualizado_em).getTime()));
    const temIds = salvos.every((r) => (r.payload as any)?.casaId);
    // Datas futuras precisam renovar a programação para incluir partidas adicionadas pela fonte.
    if (temIds && !forcar && programacaoValida(data, hoje, antigo, Date.now()) && salvos.every((r) => (r.payload as any)?.desfalques && (r.payload as any)?.oddsV === 2 && (r.payload as any)?.coberturaV === COBERTURA_V)) {
      const jogos = await corrigirPlacar90(supabaseAdmin, api, salvos.map((r) => r.payload as any))
        .then((js) => js.sort((a, b) => String(a.hora ?? "").localeCompare(String(b.hora ?? ""))));
      const finais = await comUltimos(jogos);
      if (data >= hoje && finais.some((j) => !j.palpites)) await salvarPalpites(finais);
      return Response.json({ data, jogos: finais, salvo: true });
    }
  }

  // Only server-approved dates may spend the external statistics quota.
  if (!dataPermitidaNaFonte(data, hoje)) {
    if (salvos?.length) return Response.json({ data, jogos: await comUltimos(await corrigirPlacar90(supabaseAdmin, api, salvos.map((r) => r.payload as any))), salvo: true });
    return Response.json({ erro: "Data fora do período disponível." }, { status: 400 });
  }
  let fx: { response: any[] };
  try {
    fx = await api(`fixtures?date=${data}&timezone=America/Sao_Paulo`);
  } catch (e) {
    const msg = e instanceof ErroFonte ? e.message : "Não foi possível consultar a API-Football.";
    console.error("Jogos", msg);
    // Sem a fonte, mostra a última lista guardada com um aviso, em vez de "nenhum jogo".
    if (salvos?.length) return Response.json({ data, jogos: await comUltimos(salvos.map((r) => r.payload as any)), salvo: true, aviso: `${msg} Mostrando os dados guardados.` });
    return Response.json({ erro: msg }, { status: 502 });
  }
  await salvarResultados(supabaseAdmin, fx.response).catch(() => {});
  const jogos = (fx.response as Fx[]).filter((f) => ligaCoberta(IDS, f.league));
  const anteriores = new Map((salvos ?? []).map((r) => [(r.payload as any)?.id, r.payload as any]));
  const agora = Date.now();
  const falhas = new Set<string>();
  const consultar = (path: string) => api(path).catch((e) => {
    falhas.add(e instanceof ErroFonte ? e.message : "Falha ao consultar a API-Football.");
    return null;
  });
  // Força (Elo) e gols esperados (xG) dos times dos jogos que ainda não começaram (pedido do usuário).
  const pendentes = jogos.filter((f) => naoComecou(f.fixture.status.short, f.fixture.date, agora));
  // Conta que aprende do futebol (16/12/2026): 1x2 pelos gols esperados aprendidos com os resultados guardados.
  const modeloFut = pendentes.length ? await (await import("./modelo-futebol.server")).modeloFutebol(supabaseAdmin).catch((e) => { console.error("Modelo do futebol", e); return null; }) : null;
  const { preverFutebol } = await import("./modelo-futebol");
  const [eloTimes, xgTimes] = pendentes.length ? await Promise.all([
    eloFutebol(supabaseAdmin).catch((e) => { console.error("Elo", e); return new Map<number, EloTime>(); }),
    xgDosTimes(supabaseAdmin, pendentes.flatMap((f) => [f.teams.home.id, f.teams.away.id]), 40).catch((e) => { console.error("xG", e); return new Map<number, { pro: number; contra: number; jogos: number }>(); }),
  ]) : [new Map<number, EloTime>(), new Map<number, { pro: number; contra: number; jogos: number }>()];
  const out = await emLotes(jogos, 5, async (f) => {
      const g90 = golsNoventa(f);
      const atual = { id: f.fixture.id, hora: f.fixture.date, status: f.fixture.status.short,
        placar: g90.home === null ? null : `${g90.home} × ${g90.away}`, placar90: true,
        ligaId: f.league.id, ...(f.league.season ? { temporada: f.league.season } : {}), ...(f.league.round ? { rodada: f.league.round } : {}) };
      const anterior = anteriores.get(f.fixture.id);
      const reaproveitavel = anterior?.desfalques && anterior?.oddsV === 2 && anterior?.coberturaV === COBERTURA_V;
      // Jogo já iniciado: mantém a análise feita antes do apito e atualiza só status e placar.
      if (reaproveitavel && !naoComecou(f.fixture.status.short, f.fixture.date, agora)) return { ...anterior, ...atual };
      // Escalação só existe ~1h antes do jogo: consulta apenas nessa janela (1 chamada por jogo, quando a lista renova).
      const pertoDoJogo = Date.parse(f.fixture.date) - agora < 75 * 60_000;
      const [predR, injR, oddsR, escR] = await Promise.all([
        consultar(`predictions?fixture=${f.fixture.id}`),
        consultar(`injuries?fixture=${f.fixture.id}`),
        consultar(`odds?fixture=${f.fixture.id}`),
        pertoDoJogo && !anterior?.escalacao?.casa ? consultar(`fixtures/lineups?fixture=${f.fixture.id}`) : Promise.resolve(null),
      ]);
      const esc = (escR?.response ?? []) as { team?: { id?: number }; formation?: string }[];
      const escalacao = esc.length === 2 ? { casa: esc.find((x) => x.team?.id === f.teams.home.id)?.formation ?? null, fora: esc.find((x) => x.team?.id === f.teams.away.id)?.formation ?? null } : anterior?.escalacao;
      const raw = predR?.response?.[0];
      const p = raw?.predictions;
      const inj = injR ? injR.response ?? [] : null;
      const oddsRaw = oddsR?.response?.[0];
      const desf = (id: number) => (inj ?? []).filter((x: any) => x.team?.id === id).map((x: any) => ({ nome: x.player?.name, motivo: x.player?.reason }));
      // Previsão indisponível agora, mas já guardada antes: mantém a análise e renova só odds e desfalques.
      if (!raw && reaproveitavel && !dadosIncompletos(anterior)) return { ...anterior, ...atual,
        oddsMercados: oddsRaw ? oddsMercados(oddsRaw, f.teams.home.name, f.teams.away.name) : anterior.oddsMercados,
        desfalques: inj ? { casa: desf(f.teams.home.id), fora: desf(f.teams.away.id) } : anterior.desfalques };
      const num = (v: unknown) => Number(String(v ?? "").replace("%", "")) || 0;
      const h = raw?.teams?.home?.league?.goals, a = raw?.teams?.away?.league?.goals;
      const lc0 = (num(h?.for?.average?.home) + num(a?.against?.average?.away)) / 2;
      const lf0 = (num(a?.for?.average?.away) + num(h?.against?.average?.home)) / 2;
      const pct = (s?: string) => Number(String(s ?? "0").replace("%", "")) || 0;
      // Os 5 pontos: escalações e desfalques, fase, poder ofensivo/defensivo, confronto direto e duelo tático.
      const desfalques = inj === null && anterior?.desfalques ? anterior.desfalques : { casa: desf(f.teams.home.id), fora: desf(f.teams.away.id) };
      const confrontos = confrontosFutebol(raw?.h2h, f.teams.home.id, f.fixture.date);
      const { pilares, ajuste }: { pilares: Pilar[]; ajuste: AjustePilares } = raw ? pilaresFutebol(raw, f.teams.home.name, f.teams.away.name, { casa: desfalques.casa?.length ?? 0, fora: desfalques.fora?.length ?? 0 }, confrontos, escalacao, lc0, lf0)
        : { pilares: [], ajuste: { vitoria: 0, fatorCasa: 1, fatorFora: 1 } };
      // Elo (força pelo histórico de resultados) e xG (qualidade das chances) somam-se aos 5 pontos.
      if (raw) {
        const pctFonte = { casa: pct(p?.percent?.home), empate: pct(p?.percent?.draw), fora: pct(p?.percent?.away) };
        const e = ajusteElo(eloTimes.get(f.teams.home.id), eloTimes.get(f.teams.away.id), pctFonte, f.teams.home.name, f.teams.away.name);
        const x = ajusteXg(xgTimes.get(f.teams.home.id) ?? null, xgTimes.get(f.teams.away.id) ?? null, lc0, lf0, f.teams.home.name, f.teams.away.name);
        const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
        if (e) { pilares.push(e.pilar); ajuste.vitoria = Math.round(lim(ajuste.vitoria + e.vitoria, -8, 8) * 10) / 10; }
        else {
          // Sem dados suficientes o ponto aparece do mesmo jeito, dizendo o que falta (pedido do usuário: 7 pontos em todos).
          const jc = eloTimes.get(f.teams.home.id)?.jogos ?? 0, jf = eloTimes.get(f.teams.away.id)?.jogos ?? 0;
          pilares.push({ nome: "Força (Elo)", texto: `Ainda poucos jogos na base para o Elo: ${f.teams.home.name} ${jc} e ${f.teams.away.name} ${jf} (precisa de ${ELO_JOGOS_MIN} de cada). A base cresce a cada rodada.`, efeito: "neutro: sem dados suficientes" });
        }
        if (x) pilares.push(x.pilar);
        else pilares.push({ nome: "Gols esperados (xG)", texto: `Sem xG suficiente: a liga pode não ter xG na API-Football, ou o app ainda está juntando os últimos jogos (precisa de ${XG_JOGOS_MIN} com xG de cada time; vai sendo completado a cada atualização da lista).`, efeito: "neutro: sem dados suficientes" });
        ajuste.fatorCasa = lim(ajuste.fatorCasa * (e?.fatorCasa ?? 1) * (x?.fatorCasa ?? 1), 0.85, 1.15);
        ajuste.fatorFora = lim(ajuste.fatorFora * (e?.fatorFora ?? 1) * (x?.fatorFora ?? 1), 0.85, 1.15);
      }
      const lc = lc0 * ajuste.fatorCasa, lf = lf0 * ajuste.fatorFora;
      const pc0 = pct(p?.percent?.home), pf0 = pct(p?.percent?.away);
      // 1x2 pela conta que aprende quando os dois times têm 4+ jogos na base: no teste com jogos que ela não viu, o
      // percentual da API-Football (que dá ~45% de empate em quase todo jogo) errou bem mais o resultado.
      const pv = modeloFut?.modelo && naoComecou(f.fixture.status.short, f.fixture.date, agora)
        ? preverFutebol(modeloFut.modelo, modeloFut.jogos, f.teams.home.id, f.teams.away.id, f.league.name, String(f.fixture.date).slice(0, 10)) : null;
      const resultado = pv ? { casa: Math.round(pv.casa * 1000) / 10, empate: Math.round(pv.empate * 1000) / 10, fora: Math.round(pv.fora * 1000) / 10 } : undefined;
      if (pv && raw) pilares.push({ nome: "Resultado (conta que aprende)", texto: `Pelos gols esperados aprendidos com ${modeloFut!.modelo!.jogos} jogos guardados (${f.teams.home.name} ${pv.lc.toFixed(2).replace(".", ",")} × ${pv.lf.toFixed(2).replace(".", ",")} ${f.teams.away.name}; ${pv.jogosCasa} e ${pv.jogosFora} jogos na base): ${f.teams.home.name} ${Math.round(pv.casa * 100)}%, empate ${Math.round(pv.empate * 100)}%, ${f.teams.away.name} ${Math.round(pv.fora * 100)}%. A fonte dizia ${pc0}% / ${pct(p?.percent?.draw)}% / ${pf0}%.`, efeito: "substitui o 1x2 da fonte" });
      const percent = resultado ? { casa: Math.round(resultado.casa), empate: Math.round(resultado.empate), fora: Math.round(resultado.fora) }
        : pc0 + pf0 > 0 ? { casa: Math.max(1, Math.round(pc0 + ajuste.vitoria)), empate: pct(p?.percent?.draw), fora: Math.max(1, Math.round(pf0 - ajuste.vitoria)) }
        : { casa: pc0, empate: pct(p?.percent?.draw), fora: pf0 };
      return {
        id: f.fixture.id, hora: f.fixture.date, status: f.fixture.status.short,
        // "Primera División" existe em vários países: nas sul-americanas o país vai junto no nome.
        liga: primeiraSulAmericana(f.league) ? `${PAIS_PT[f.league.country ?? ""] ?? f.league.country} · ${f.league.name}` : f.league.name, ligaLogo: f.league.logo,
        casaId: f.teams.home.id, foraId: f.teams.away.id,
        casa: f.teams.home.name, casaLogo: f.teams.home.logo, fora: f.teams.away.name, foraLogo: f.teams.away.logo,
        placar: atual.placar, placar90: true, ligaId: atual.ligaId, ...(atual.temporada ? { temporada: atual.temporada } : {}), ...(atual.rodada ? { rodada: atual.rodada } : {}),
        lc, lf, desfalques, pilares, ajustePilares: ajuste, ...(escalacao ? { escalacao } : {}), percentFonte: { casa: pc0, empate: pct(p?.percent?.draw), fora: pf0 }, ...(resultado ? { resultadoModelo: true } : {}),
        dadosColetadosEm: new Date().toISOString(),
        contextoEstatistico: { casa: raw?.teams?.home?.league ?? null, fora: raw?.teams?.away?.league ?? null },
        percent, oddsV: 2, coberturaV: COBERTURA_V, oddsMercados: !oddsRaw && anterior?.oddsMercados ? anterior.oddsMercados : oddsMercados(oddsRaw, f.teams.home.name, f.teams.away.name), dica: p?.advice ?? null, gols: p?.under_over ?? null,
        // Todos os mercados (sem corte), com os mesmos ajustes, para as listas de odds altas.
        mercadosTodos: calcularMercados(raw, f.teams.home.name, f.teams.away.name, 30, { ...ajuste, ...(resultado ? { resultado } : {}),
          porMercado: (nome, prob) => ajustarMercadoPorConfronto(nome, prob, f.teams.home.name, f.teams.away.name, confrontos) }),
        mercados: calcularMercados(raw, f.teams.home.name, f.teams.away.name, undefined, { ...ajuste, ...(resultado ? { resultado } : {}),
          porMercado: (nome, prob) => ajustarMercadoPorConfronto(nome, prob, f.teams.home.name, f.teams.away.name, confrontos) }),
        confrontos,
        melhor: Math.max(percent.casa, percent.empate, percent.fora),
      };
  });
  out.sort((a, b) => String(a.hora ?? "").localeCompare(String(b.hora ?? "")));
  const aviso = falhas.size ? `Parte dos dados não foi atualizada: ${[...falhas].join(" ")}` : undefined;
  if (aviso) console.error("Jogos", aviso);
  const res = { data, jogos: out, ...(aviso ? { aviso } : {}) };
  if (out.length) {
    const { error } = await supabaseAdmin.from("previsoes").upsert(
      out.map((j) => ({ fixture_id: j.id, data, liga: j.liga, casa: j.casa, fora: j.fora, hora: j.hora,
        payload: j as any, atualizado_em: new Date().toISOString() })),
    );
    if (error) console.error("Erro ao salvar previsões", error.message);
  }
  const finais = await comUltimos(out, true);
  // Palpites só são (re)gravados antes do jogo começar.
  await salvarPalpites(finais.filter((j) => naoComecou(j.status, j.hora, agora)));
  return Response.json({ ...res, jogos: finais });
}

/**
 * Confrontos diretos (até 10, mais recentes primeiro) da resposta de "predictions" da API-Football, só jogos
 * encerrados antes deste, com os gols na orientação do jogo de hoje (gc = mandante de hoje).
 */
function confrontosFutebol(h2h: unknown, casaId: number, hora: string): { data: string; gc: number; gf: number }[] {
  if (!Array.isArray(h2h)) return [];
  const out: { data: string; gc: number; gf: number }[] = [];
  for (const x of h2h as (FixtureGols & { fixture?: { date?: string }; teams?: { home?: { id?: number } } })[]) {
    const d = x.fixture?.date ?? "";
    if (!["FT", "AET", "PEN"].includes(x.fixture?.status?.short ?? "") || !(Date.parse(d) < Date.parse(hora))) continue;
    const { home: gh, away: ga } = golsNoventa(x);
    if (typeof gh !== "number" || typeof ga !== "number") continue;
    const casaMandante = x.teams?.home?.id === casaId;
    out.push({ data: d, gc: casaMandante ? gh : ga, gf: casaMandante ? ga : gh });
  }
  return out.sort((a, b) => b.data.localeCompare(a.data)).slice(0, 10);
}

/**
 * Jogos guardados antes da regra dos 90 minutos que foram para a prorrogação: relê só esses na fonte (até 20 por
 * consulta) e corrige o placar guardado para o dos 90 minutos, uma vez (`placar90`).
 */
async function corrigirPlacar90(admin: Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"], api: (p: string) => Promise<{ response: any[] }>, jogos: any[]): Promise<any[]> {
  const velhos = jogos.filter((j) => FOI_PRORROGACAO.has(j?.status) && !j?.placar90);
  if (!velhos.length) return jogos;
  const corrigidos = new Map<number, string>();
  for (let i = 0; i < velhos.length; i += 20) {
    const r = await api(`fixtures?ids=${velhos.slice(i, i + 20).map((j) => j.id).join("-")}`).catch(() => null);
    for (const f of (r?.response ?? []) as (FixtureGols & { fixture: { id: number } })[]) {
      const g = golsNoventa(f);
      if (g.home !== null) corrigidos.set(f.fixture.id, `${g.home} × ${g.away}`);
    }
  }
  if (!corrigidos.size) return jogos;
  const novos = jogos.map((j) => (corrigidos.has(j?.id) ? { ...j, placar: corrigidos.get(j.id), placar90: true } : j));
  for (const j of novos.filter((x) => corrigidos.has(x?.id))) {
    await admin.from("previsoes").update({ payload: j }).eq("fixture_id", j.id);
  }
  return novos;
}
