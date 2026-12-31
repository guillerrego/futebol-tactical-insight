// "4 do dia": 2 simples e 2 múltiplas (2 ou 3 pernas), odd total entre 1,45 e 1,65, futebol e NBA juntos,
// com as maiores chances de bater. Chance = modelo do app + confrontos diretos + correção pelo histórico +
// mistura com a chance da casa. Só mercados com odd real da 99play. Regras puras.
// Desde 13/12/2026: futebol com todos os mercados do app (`mercadosTodos`: gols por time, resultado + gols, par/ímpar…)
// e NBA com a chance dos totais pela calculadora (ritmo, ataque × defesa, desfalques).
import { temValor } from "./ev-minimo";
import { acertou } from "./acertos";
import { chanceCasa, chanceHandicap, chanceMais, chanceMaisTime, type JogoNBA } from "./nba";
import { valorNBA } from "./nba-valor";
import { chanceMaisNBA } from "./nba-pontuacao";
import { chanceAjustada, chanceDaCasa, mesmoTime, oddsDoJogo, oddsDoJogoPontuado, type Odd99 } from "./odds-99play";
import type { TotalNBA99 } from "./odds-99play-nba";

export const ODD_MIN_DIA = 1.45, ODD_MAX_DIA = 1.65;
/** Simples: chance mínima. Pernas de múltipla: odd 1,10–1,44 e chance mínima maior (são várias). */
export const CHANCE_SIMPLES_DIA = 70, CHANCE_PERNA_DIA = 75, ODD_PERNA_MIN = 1.1, ODD_PERNA_MAX = 1.44;
/** Peso máximo dos confrontos diretos (25%), encolhido pelo número de jogos. */
export const PESO_CONFRONTO = 0.25;
/** Diferença máxima (pontos) entre a chance do app e a da odd nas "Odds acima de 2". */
export const DIFERENCA_MAXIMA_ODDS_ALTAS = 25;

export type Esporte = "futebol" | "nba";
export type CandidatoDia = { esporte: Esporte; fixture: number; jogo: string; hora: string; mercado: string; chance: number; odd: number; ev: number; confronto?: string;
  /** Id do jogo na 99play, para o botão que abre o mercado na casa. */
  evento99?: number;
  /** Nome do jogo como está na 99play, para conferir se a odd é do jogo certo. */
  jogo99?: string;
  /** NBA: linha alternativa (não a principal) da 99play. */
  alternativa?: boolean;
  /** Estatísticas usadas no palpite (ex.: escanteios no campeonato). */
  detalhe?: string;
  /** Chance justa da Pinnacle (sem margem) no mesmo mercado, quando ela tem (Certeiras desde 13/12/2026). */
  pinnacle?: number };
export type PalpiteDia = { tipo: "simples" | "multipla"; pernas: CandidatoDia[]; odd: number; chance: number;
  /** Casa em que a múltipla 7,5+ foi montada (todas as pernas na mesma casa), desde 30/12/2026. Sem = 99play. */
  casa?: CasaMultipla };
export type CasaMultipla = "99play" | "Velvet" | "1win";

/** Mistura a chance com a frequência nos confrontos diretos: peso 25% × n/(n+5). */
export function comConfronto(chance: number, acertos: number, n: number): number {
  if (!n) return chance;
  const w = PESO_CONFRONTO * n / (n + 5);
  return Math.round((chance * (1 - w) + acertos / n * 100 * w) * 10) / 10;
}

/** Acerto de um mercado de futebol num placar (inclui gols de time "Time: Mais de L gols"). */
export function acertouFutebol(mercado: string, casa: string, fora: string, gc: number, gf: number): boolean | null {
  const m = mercado.match(/^(.+): (Mais|Menos) de ([\d.]+) gols$/);
  if (m) {
    const g = m[1] === casa ? gc : m[1] === fora ? gf : null;
    return g === null ? null : m[2] === "Mais" ? g > Number(m[3]) : g < Number(m[3]);
  }
  return acertou(mercado, casa, fora, gc, gf);
}

/** Acerto de total/pontos de time da NBA num placar (casa/fora de hoje). */
export function acertouNBA(mercado: string, casa: string, fora: string, pc: number, pf: number): boolean | null {
  const m = mercado.trim().match(/^(?:(.+?)\s*:\s*)?(mais|menos) de (\d+(?:\.\d+)?) pontos$/i);
  if (!m) return null;
  const pref = m[1]?.trim();
  const pts = !pref || /^total do jogo$/i.test(pref) ? pc + pf : mesmoTime(pref, casa) ? pc : mesmoTime(pref, fora) ? pf : null;
  if (pts === null) return null;
  const l = Number(m[3]);
  if (pts === l) return null;
  return m[2]!.toLowerCase() === "mais" ? pts > l : pts < l;
}

type JogoFutDia = { id: number; hora: string; casa: string; fora: string; placar?: string | null; status?: string;
  percent: { casa: number; empate: number; fora: number }; mercados?: { nome: string; prob: number }[]; principais?: { nome: string; prob: number }[];
  confrontos?: { data: string; gc: number; gf: number }[]; lc?: number; lf?: number; casaId?: number; foraId?: number; pilares?: unknown[];
  /** Todos os mercados calculados (sem o corte de 75%), para as listas de odds altas. */
  mercadosTodos?: { nome: string; prob: number }[];
  /** Resumo das estatísticas de escanteios no campeonato (só nas odds acima de 2). */
  escResumo?: string };

/** Candidatos de futebol: todo mercado do app com odd real da 99play, em jogo que ainda não começou. */
/**
 * `oddsAltas`: as mudanças de 06/12 (casar o jogo por pontuação, leitura rígida de escanteios/1º tempo, todos os
 * mercados sem o corte de 75% e cartões fora) valem só para a lista "Odds acima de 2", a pedido do usuário.
 */
export function candidatosFutebolDia(jogos: JogoFutDia[], odds: Odd99[], corrigir: (p: number) => number, agora: number, probMin = 60, oddsAltas = false): CandidatoDia[] {
  const out: CandidatoDia[] = [];
  for (const j of jogos) {
    if (j.placar || !(Date.parse(j.hora) > agora)) continue;
    const o = (oddsAltas ? oddsDoJogoPontuado : oddsDoJogo)(odds, j.casa, j.fora);
    if (!o) continue;
    const mapa = oddsAltas ? (o.mercadosEstritos ?? o.mercados) : o.mercados;
    const oddDe = (nome: string) => {
      if (nome === "Empate") return o.empate;
      if (nome === `Vitória ${j.casa}`) return o.um;
      if (nome === `Vitória ${j.fora}`) return o.dois;
      for (const [k, v] of Object.entries(mapa ?? {})) if (k.replaceAll("{C}", j.casa).replaceAll("{F}", j.fora) === nome) return v;
      return 0;
    };
    const vistos = new Set<string>();
    const lista: { nome: string; prob: number }[] = [{ nome: `Vitória ${j.casa}`, prob: j.percent.casa }, { nome: "Empate", prob: j.percent.empate }, { nome: `Vitória ${j.fora}`, prob: j.percent.fora }, ...(j.principais ?? []), ...(j.mercados ?? []), ...(j.mercadosTodos ?? [])];
    for (const m of lista) {
      // Cartões fora até a leitura da 99play ser confirmada (as odds não batiam com a casa).
      if (vistos.has(m.nome) || (oddsAltas && m.nome.startsWith("Cartões:"))) continue;
      vistos.add(m.nome);
      const odd = oddDe(m.nome);
      if (!(odd > 1) || m.prob < probMin) continue;
      // Odds acima de 2: se a chance do app e a da odd discordam demais, quase sempre é mercado lido errado
      // (ex.: "Mais de 1,5 escanteios" pagando 2,13): fica de fora em vez de virar palpite.
      if (oddsAltas && Math.abs(m.prob - chanceDaCasa(odd)) > DIFERENCA_MAXIMA_ODDS_ALTAS) continue;
      const cs = (j.confrontos ?? []).map((c) => acertouFutebol(m.nome, j.casa, j.fora, c.gc, c.gf)).filter((x): x is boolean => x !== null);
      // Jogos com os 5 pontos já têm o confronto direto nas probabilidades: não aplica de novo.
      const comH2H = j.pilares?.length ? m.prob : comConfronto(m.prob, cs.filter(Boolean).length, cs.length);
      const chance = Math.round(chanceAjustada(corrigir(comH2H), odd) * 10) / 10;
      out.push({ esporte: "futebol", fixture: j.id, jogo: `${j.casa} × ${j.fora}`, hora: j.hora, mercado: m.nome, chance, odd, evento99: o.eventoId, jogo99: `${o.casa} × ${o.fora}`, ...(j.escResumo && m.nome.startsWith("Escanteios: ") ? { detalhe: j.escResumo } : {}),
        ev: Math.round((chance / 100 * odd - 1) * 100), ...(cs.length ? { confronto: `bateu ${cs.filter(Boolean).length}/${cs.length} nos confrontos diretos` } : {}) });
    }
  }
  return out;
}

/** Candidatos da NBA: total e pontos de cada time (linha principal e alternativas até ±8), vencedor e handicap da 99play. */
/** Pontos esperados e variação da calculadora da NBA (ritmo, ataque × defesa, desfalques) para um jogo. */
export type CalcNBADia = { total: number; desvio: number; casa: { pontos: number; desvio: number }; fora: { pontos: number; desvio: number } };

export function candidatosNBADia(jogos: JogoNBA[], totais: TotalNBA99[], corrigir: (p: number) => number, agora: number, probMin = 60,
  /** Calculadora por jogo (id do jogo); quando há, a chance dos totais vem dela (pedido do usuário em 13/12/2026). */
  calc: Record<string, CalcNBADia> = {}): CandidatoDia[] {
  const out: CandidatoDia[] = [];
  for (const j of jogos) {
    if (j.encerrado || j.casa.placar !== undefined || !(Date.parse(j.hora) > agora)) continue;
    if (!j.casa.historico || !j.fora.historico || j.casa.historico.geral.jogos < 3 || j.fora.historico.geral.jogos < 3) continue;
    const t = totais.find((o) => (mesmoTime(o.casa, j.casa.nome) && mesmoTime(o.fora, j.fora.nome)) || (mesmoTime(o.casa, j.fora.nome) && mesmoTime(o.fora, j.casa.nome)));
    if (!t) continue;
    const jogo = `${j.fora.nome} @ ${j.casa.nome}`;
    const cf = j.confrontos ?? [];
    const avaliar = (linhas: { linha: number; mais: number; menos: number }[], principal: number, pm: (l: number) => number, prefixo: string, pontos: (c: { casaPts: number; foraPts: number }) => number) => {
      const vistas = new Set<number>();
      for (const l of linhas) {
        if (vistas.has(l.linha) || Number.isInteger(l.linha) || Math.abs(l.linha - principal) > 8) continue;
        vistas.add(l.linha);
        const pMais = pm(l.linha) * 100;
        for (const [sentido, p, odd] of [["mais", pMais, l.mais], ["menos", 100 - pMais, l.menos]] as const) {
          if (!(odd > 1) || p < probMin) continue;
          const ok = cf.filter((c) => (sentido === "mais" ? pontos(c) > l.linha : pontos(c) < l.linha)).length;
          const comH2H = comConfronto(p, ok, cf.length);
          const v = valorNBA(corrigir(comH2H), odd);
          const palavra = prefixo ? sentido : sentido === "mais" ? "Mais" : "Menos";
          out.push({ esporte: "nba", fixture: Number(j.id), jogo, hora: j.hora, mercado: `${prefixo}${palavra} de ${l.linha} pontos`, chance: v.chance, odd, ev: v.ev, evento99: t.eventoId, jogo99: `${t.fora} @ ${t.casa}`, alternativa: Math.abs(l.linha - principal) > 1e-9,
            ...(cf.length ? { confronto: `bateu ${ok}/${cf.length} nos confrontos diretos` } : {}) });
        }
      }
    };
    const k = calc[j.id];
    avaliar([t, ...(t.variacoes ?? [])], t.linha, (l) => (k ? chanceMaisNBA(k.total, k.desvio, l) / 100 : chanceMais(j, l)), "", (c) => c.casaPts + c.foraPts);
    for (const lt of t.times ?? []) {
      const lado = mesmoTime(lt.nome, j.casa.nome) ? "casa" : mesmoTime(lt.nome, j.fora.nome) ? "fora" : null;
      if (!lado) continue;
      avaliar([lt, ...(lt.variacoes ?? [])], lt.linha, (l) => (k ? chanceMaisNBA(k[lado].pontos, k[lado].desvio, l) / 100 : chanceMaisTime(j, lado, l)), `${j[lado].nome}: `, (c) => (lado === "casa" ? c.casaPts : c.foraPts));
    }
    // Vencedor e handicap (spread): chance de vitória do app (log5) e diferença prevista; confronto direto pela diferença.
    const empurrar = (mercado: string, p: number, odd: number, ok: number) => {
      if (!(odd > 1) || p < probMin) return;
      const v = valorNBA(corrigir(comConfronto(p, ok, cf.length)), odd);
      out.push({ esporte: "nba", fixture: Number(j.id), jogo, hora: j.hora, mercado, chance: v.chance, odd, ev: v.ev, evento99: t.eventoId, jogo99: `${t.fora} @ ${t.casa}`, ...(cf.length ? { confronto: `bateu ${ok}/${cf.length} nos confrontos diretos` } : {}) });
    };
    const ladoDe = (nome: string) => (mesmoTime(nome, j.casa.nome) ? "casa" : mesmoTime(nome, j.fora.nome) ? "fora" : null);
    const dif = (c: { casaPts: number; foraPts: number }, lado: "casa" | "fora") => (lado === "casa" ? c.casaPts - c.foraPts : c.foraPts - c.casaPts);
    for (const [nome, odd] of Object.entries(t.vencedor ?? {})) {
      const lado = ladoDe(nome);
      if (!lado) continue;
      const p = (lado === "casa" ? chanceCasa(j) : 1 - chanceCasa(j)) * 100;
      empurrar(`Vitória ${j[lado].nome}`, p, odd, cf.filter((c) => dif(c, lado) > 0).length);
    }
    for (const h of t.handicaps ?? []) {
      const lado = ladoDe(h.nome);
      if (!lado || Number.isInteger(h.linha)) continue;
      empurrar(`Handicap ${j[lado].nome} ${h.linha > 0 ? "+" : ""}${h.linha}`, chanceHandicap(j, lado, h.linha) * 100, h.odd, cf.filter((c) => dif(c, lado) + h.linha > 0).length);
    }
  }
  return out;
}

const naFaixa = (odd: number) => odd >= ODD_MIN_DIA && odd <= ODD_MAX_DIA;
const arred2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Monta (ou completa) os 4 do dia: 2 simples (odd 1,45–1,65, chance 70%+, EV+, maior chance) e 2 múltiplas de
 * 2 ou 3 pernas (cada perna odd 1,10–1,44, chance 75%+, EV+; odd total 1,45–1,65; maior chance conjunta).
 * Nenhum jogo se repete entre os 4. `existentes` (já guardados) ficam e só as vagas faltantes são preenchidas.
 */
export function montarPalpitesDia(cands: CandidatoDia[], existentes: PalpiteDia[] = []): PalpiteDia[] {
  const out = [...existentes];
  const usados = new Set(out.flatMap((p) => p.pernas.map((x) => `${x.esporte}:${x.fixture}`)));
  const chave = (c: CandidatoDia) => `${c.esporte}:${c.fixture}`;
  const simples = cands.filter((c) => naFaixa(c.odd) && c.chance >= CHANCE_SIMPLES_DIA && temValor(c.ev)).sort((a, b) => b.chance - a.chance);
  while (out.filter((p) => p.tipo === "simples").length < 2) {
    const c = simples.find((x) => !usados.has(chave(x)));
    if (!c) break;
    usados.add(chave(c));
    out.push({ tipo: "simples", pernas: [c], odd: c.odd, chance: c.chance });
  }
  while (out.filter((p) => p.tipo === "multipla").length < 2) {
    // A melhor perna de cada jogo livre (as 25 de maior chance), para não explodir as combinações.
    const porJogo = new Map<string, CandidatoDia>();
    for (const c of cands) {
      if (usados.has(chave(c)) || c.odd < ODD_PERNA_MIN || c.odd > ODD_PERNA_MAX || c.chance < CHANCE_PERNA_DIA || !temValor(c.ev)) continue;
      const a = porJogo.get(chave(c));
      if (!a || c.chance > a.chance) porJogo.set(chave(c), c);
    }
    const pernas = [...porJogo.values()].sort((a, b) => b.chance - a.chance).slice(0, 25);
    let melhor: PalpiteDia | null = null;
    const testar = (ps: CandidatoDia[]) => {
      const odd = arred2(ps.reduce((s, p) => s * p.odd, 1));
      if (!naFaixa(odd)) return;
      const chance = Math.round(ps.reduce((s, p) => s * p.chance / 100, 1) * 1000) / 10;
      if (!melhor || chance > melhor.chance) melhor = { tipo: "multipla", pernas: ps, odd, chance };
    };
    for (let a = 0; a < pernas.length; a++) for (let b = a + 1; b < pernas.length; b++) {
      testar([pernas[a]!, pernas[b]!]);
      for (let c = b + 1; c < pernas.length; c++) testar([pernas[a]!, pernas[b]!, pernas[c]!]);
    }
    if (!melhor) break;
    for (const p of (melhor as PalpiteDia).pernas) usados.add(chave(p));
    out.push(melhor);
  }
  return out.sort((a, b) => (a.tipo === b.tipo ? b.chance - a.chance : a.tipo === "simples" ? -1 : 1));
}

export type LinhaResumoDia = { nome: string; resolvidos: number; ganhou: number; acerto: number; chanceMedia: number; oddMedia: number; lucro: number; roi: number };

/**
 * Estatísticas dos palpites conferidos (ganhou/perdeu; anulados e pendentes ficam de fora): acerto, chance média
 * prometida, odd média e lucro em unidades apostando 1 em cada palpite (ganhou = odd − 1, perdeu = −1).
 */
export function resumoPalpitesDia(palpites: { tipo: "simples" | "multipla"; odd: number; chance: number; resultado: "ganhou" | "perdeu" | "anulada" | null }[]): LinhaResumoDia[] {
  const linha = (nome: string, ps: typeof palpites): LinhaResumoDia => {
    const r = ps.filter((p) => p.resultado === "ganhou" || p.resultado === "perdeu");
    const n = r.length, g = r.filter((p) => p.resultado === "ganhou");
    const lucro = Math.round((g.reduce((s, p) => s + p.odd - 1, 0) - (n - g.length)) * 100) / 100;
    const media = (f: (p: (typeof r)[number]) => number) => (n ? Math.round(r.reduce((s, p) => s + f(p), 0) / n * 100) / 100 : 0);
    return { nome, resolvidos: n, ganhou: g.length, acerto: n ? Math.round(g.length / n * 1000) / 10 : 0, chanceMedia: Math.round(media((p) => p.chance) * 10) / 10,
      oddMedia: media((p) => p.odd), lucro, roi: n ? Math.round(lucro / n * 1000) / 10 : 0 };
  };
  return [linha("Geral", palpites), linha("Simples", palpites.filter((p) => p.tipo === "simples")), linha("Múltiplas", palpites.filter((p) => p.tipo === "multipla"))];
}

/** Chave das seleções de um palpite ou aposta (jogo + mercado de cada perna, em ordem), para reconhecer apostas do 4 do dia. */
export function chaveSelecoes(pernas: { fixture: number; mercado: string }[]): string {
  return pernas.map((p) => `${p.fixture}|${p.mercado.trim().toLowerCase()}`).sort().join("§");
}
/** Chave de uma aposta registrada (simples ou múltipla). */
export function chaveAposta(a: { fixture_id: number; mercado: string; pernas?: unknown }): string {
  const ps = Array.isArray(a.pernas) ? (a.pernas as { fixture_id?: unknown; mercado?: unknown }[]) : null;
  return chaveSelecoes(ps?.length ? ps.map((p) => ({ fixture: Number(p.fixture_id), mercado: String(p.mercado ?? "") })) : [{ fixture: Number(a.fixture_id), mercado: a.mercado }]);
}

/**
 * Mercados que as casas têm mais dificuldade de precificar (menos dinheiro e menos atenção, então a odd erra mais):
 * futebol — escanteios, gols no 1º tempo, gols/“marca” de cada time, ambos marcam e handicaps (fora ficam vitória,
 * empate, chance dupla e total de gols do jogo, os mais apostados); NBA — pontos de cada time e linhas alternativas
 * de total (fora ficam a linha principal, vencedor e handicap).
 */
export function mercadoDificil(c: Pick<CandidatoDia, "esporte" | "mercado" | "alternativa">): boolean {
  const m = c.mercado.trim();
  if (c.esporte === "nba") {
    if (/^(vit[oó]ria|handicap) /i.test(m)) return false;
    if (/^.+:\s*(mais|menos) de [\d.]+ pontos$/i.test(m) && !/^total do jogo:/i.test(m)) return true;
    return c.alternativa === true;
  }
  if (/^Vitória |^Empate$| ou empate$|\(sem empate\)$|^(Mais|Menos) de [\d.]+ gols$|^Cartões: /.test(m)) return false;
  return true;
}

/** Mercados das "Odds acima de 2" (pedido do usuário, só futebol): escanteios, 1x2 e dupla chance. */
export function mercadoOddsAltas(c: Pick<CandidatoDia, "esporte" | "mercado">): boolean {
  const m = c.mercado.trim();
  if (c.esporte !== "futebol") return false;
  return /^Escanteios: |^Vitória |^Empate$| ou empate$|\(sem empate\)$/.test(m);
}

/** Múltipla de 3 com as seleções de maior chance, uma por jogo. */
export function multiplaDe3<T extends { fixture: number; chance: number; odd: number }>(lista: T[]): { pernas: T[]; chance: number; odd: number } | null {
  const pernas: T[] = [];
  for (const x of [...lista].sort((a, b) => b.chance - a.chance)) {
    if (pernas.some((p) => p.fixture === x.fixture)) continue;
    pernas.push(x);
    if (pernas.length === 3) break;
  }
  if (pernas.length < 3) return null;
  return { pernas, chance: Math.round(pernas.reduce((s, p) => s * p.chance / 100, 1) * 1000) / 10, odd: Math.round(pernas.reduce((s, p) => s * p.odd, 1) * 100) / 100 };
}

/**
 * Múltipla das odds acima de 2 (pedido do usuário): 2 de escanteios + 1 de dupla chance (ou 1x2 se não houver),
 * as de maior chance, cada uma de um jogo. Se faltar algum tipo, completa com a próxima de maior chance e avisa.
 */
export function multiplaEscanteios<T extends { fixture: number; chance: number; odd: number; mercado: string }>(lista: T[]): { pernas: T[]; chance: number; odd: number; completada: boolean } | null {
  const ordem = [...lista].sort((a, b) => b.chance - a.chance);
  const pernas: T[] = [];
  const livre = (x: T) => !pernas.some((p) => p.fixture === x.fixture);
  const pega = (f: (x: T) => boolean, n: number) => { for (const x of ordem) { if (n <= 0) break; if (f(x) && livre(x)) { pernas.push(x); n--; } } };
  pega((x) => x.mercado.startsWith("Escanteios: "), 2);
  const antes = pernas.length;
  pega((x) => / ou empate$|\(sem empate\)$/.test(x.mercado), 1);
  if (pernas.length === antes) pega((x) => /^Vitória |^Empate$/.test(x.mercado), 1);
  const completada = pernas.length < 3;
  pega(() => true, 3 - pernas.length);
  if (pernas.length < 3) return null;
  return { pernas, completada, chance: Math.round(pernas.reduce((s, p) => s * p.chance / 100, 1) * 1000) / 10, odd: Math.round(pernas.reduce((s, p) => s * p.odd, 1) * 100) / 100 };
}

/** Lê o JSON do palpite da IA (odds de 1,80 a 2,20), descartando ids fora da lista e campos inválidos. */
export function lerRespostaIA(texto: string, n: number): { itens: { id: number; veredito: "aposto" | "passo"; chance: number; motivo: string }[]; multipla?: { veredito: "aposto" | "passo"; motivo: string }; melhores: number[]; resumo: string } | null {
  const ini = texto.indexOf("{"), fim = texto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return null;
  let j: { itens?: unknown; multipla?: { veredito?: unknown; motivo?: unknown }; melhores?: unknown; resumo?: unknown };
  try { j = JSON.parse(texto.slice(ini, fim + 1)); } catch { return null; }
  const vere = (v: unknown): "aposto" | "passo" | null => (v === "aposto" || v === "passo" ? v : null);
  const vistos = new Set<number>();
  const itens = (Array.isArray(j.itens) ? j.itens : []).flatMap((x: { id?: unknown; veredito?: unknown; chance?: unknown; motivo?: unknown }) => {
    const id = Number(x?.id), v = vere(x?.veredito), ch = Number(x?.chance);
    if (!Number.isInteger(id) || id < 1 || id > n || vistos.has(id) || !v || !Number.isFinite(ch)) return [];
    vistos.add(id);
    return [{ id, veredito: v, chance: Math.max(0, Math.min(100, Math.round(ch))), motivo: String(x.motivo ?? "").slice(0, 200) }];
  });
  if (!itens.length) return null;
  const mv = vere(j.multipla?.veredito);
  const melhores = [...new Set((Array.isArray(j.melhores) ? j.melhores : []).map(Number))].filter((id) => Number.isInteger(id) && id >= 1 && id <= n).slice(0, 2);
  return { itens, ...(mv ? { multipla: { veredito: mv, motivo: String(j.multipla?.motivo ?? "").slice(0, 300) } } : {}), melhores, resumo: String(j.resumo ?? "").slice(0, 400) };
}

/**
 * `x` cobre a perna `perna` da múltipla: é do mesmo jogo e ganha em todo resultado em que a perna perde.
 * Escanteios: "Mais de L" é coberto por "Menos de L'" com L' ≥ L (e o contrário). 1x2/dupla chance: conferido em
 * todos os placares de 0×0 a 7×7 (ex.: "A ou empate" é coberto por "Vitória B").
 */
export function cobrePerna(perna: Pick<CandidatoDia, "fixture" | "jogo" | "mercado">, x: Pick<CandidatoDia, "fixture" | "mercado">): boolean {
  if (perna.fixture !== x.fixture || perna.mercado === x.mercado) return false;
  const esc = (m: string) => { const r = m.match(/^Escanteios: (Mais|Menos) de ([\d.]+)$/); return r ? { mais: r[1] === "Mais", l: Number(r[2]) } : null; };
  const a = esc(perna.mercado), b = esc(x.mercado);
  if (a || b) return !!a && !!b && a.mais !== b.mais && (a.mais ? b.l >= a.l : b.l <= a.l);
  const [casa, fora] = perna.jogo.split(" × ");
  if (!casa || !fora) return false;
  let algum = false;
  for (let gc = 0; gc <= 7; gc++) for (let gf = 0; gf <= 7; gf++) {
    const p = acertouFutebol(perna.mercado, casa, fora, gc, gf), q = acertouFutebol(x.mercado, casa, fora, gc, gf);
    if (p === null || q === null) return false;
    if (!p) { algum = true; if (!q) return false; }
  }
  return algum;
}

/** Lê as 2 múltiplas de cobertura da IA: 2 ou 3 pernas válidas, um jogo por perna, pelo menos uma perna que cobre. */
export function lerCoberturasIA(texto: string, n: number, cobre: (id: number) => boolean): { pernas: number[]; motivo: string }[] | null {
  const ini = texto.indexOf("{"), fim = texto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return null;
  let j: { coberturas?: unknown };
  try { j = JSON.parse(texto.slice(ini, fim + 1)); } catch { return null; }
  const out: { pernas: number[]; motivo: string }[] = [];
  for (const c of Array.isArray(j.coberturas) ? j.coberturas as { pernas?: unknown; motivo?: unknown }[] : []) {
    const ids = [...new Set((Array.isArray(c?.pernas) ? c.pernas : []).map(Number))].filter((id) => Number.isInteger(id) && id >= 1 && id <= n);
    if (ids.length < 2 || ids.length > 3 || !ids.some(cobre)) continue;
    const chave = [...ids].sort().join(",");
    if (out.some((o) => [...o.pernas].sort().join(",") === chave)) continue;
    out.push({ pernas: ids, motivo: String(c.motivo ?? "").slice(0, 300) });
    if (out.length === 2) break;
  }
  return out.length ? out : null;
}

/** Faixa da "Múltipla odd 3 a 5" do futebol (pedido do usuário). */
export const ODD_MIN_3A5 = 3, ODD_MAX_3A5 = 5;

/**
 * Múltipla com odd total na faixa e a maior chance de acertar tudo (busca em feixe, um palpite por jogo, até 6
 * pernas). Sem combinação na faixa, devolve null.
 */
export function multiplaNaFaixa<T extends Pick<CandidatoDia, "fixture" | "odd" | "chance">>(cands: T[], min = ODD_MIN_3A5, max = ODD_MAX_3A5, maxPernas = 6) {
  const lista = [...cands].sort((a, b) => b.chance - a.chance);
  type E = { pernas: T[]; odd: number; chance: number; ultimo: number };
  let feixe: E[] = [{ pernas: [], odd: 1, chance: 1, ultimo: -1 }];
  let melhor: E | null = null;
  for (let n = 0; n < maxPernas && feixe.length; n++) {
    const prox: E[] = [];
    for (const e of feixe) for (let i = e.ultimo + 1; i < lista.length; i++) {
      const c = lista[i]!;
      if (e.pernas.some((p) => p.fixture === c.fixture)) continue;
      const novo = { pernas: [...e.pernas, c], odd: e.odd * c.odd, chance: e.chance * c.chance / 100, ultimo: i };
      const oddR = Math.round(novo.odd * 100) / 100;
      if (oddR > max) continue;
      if (oddR >= min) { if (novo.pernas.length >= 2 && (!melhor || novo.chance > melhor.chance + 1e-12)) melhor = novo; continue; }
      prox.push(novo);
    }
    feixe = prox.sort((a, b) => b.chance * Math.log(b.odd) - a.chance * Math.log(a.odd)).slice(0, 400);
  }
  return melhor ? { pernas: melhor.pernas, odd: Math.round(melhor.odd * 100) / 100, chance: Math.round(melhor.chance * 1000) / 10 } : null;
}

/** Lê a escolha da IA (palpites do dia): ids válidos, sem repetir, no máximo `max`. */
export function lerEscolhaIA(texto: string, n: number, max = 10): { palpites: { id: number; confianca: "alta" | "media"; motivo: string }[]; resumo: string } | null {
  const ini = texto.indexOf("{"), fim = texto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return null;
  let j: { palpites?: unknown; resumo?: unknown };
  try { j = JSON.parse(texto.slice(ini, fim + 1)); } catch { return null; }
  const vistos = new Set<number>();
  const palpites = (Array.isArray(j.palpites) ? j.palpites as { id?: unknown; confianca?: unknown; motivo?: unknown }[] : []).flatMap((x) => {
    const id = Number(x?.id);
    if (!Number.isInteger(id) || id < 1 || id > n || vistos.has(id)) return [];
    vistos.add(id);
    return [{ id, confianca: x.confianca === "alta" ? "alta" as const : "media" as const, motivo: String(x.motivo ?? "").slice(0, 220) }];
  }).slice(0, max);
  return palpites.length ? { palpites, resumo: String(j.resumo ?? "").slice(0, 400) } : null;
}

// ---------- Filtros extras das Certeiras (pedido do usuário em 13/12/2026) ----------
/** Palpite em que o app dá mais de 10 pontos de chance acima da Pinnacle fica de fora (costuma ser erro do app). */
export const DIFERENCA_MAX_PINNACLE = 10;
/** Tipo de mercado pausado: 15+ palpites conferidos e acerto 10+ pontos abaixo da chance prometida. */
export const MIN_RESOLVIDOS_PAUSA = 15, QUEDA_PAUSA = 10;

/** Tipo do mercado para as estatísticas (futebol pelo ranking dos Melhores mercados; NBA por grupo). */
export function tipoCerteira(c: { esporte: Esporte; mercado: string }, tipoFutebol: (m: string) => string): string {
  if (c.esporte === "futebol") return tipoFutebol(c.mercado);
  if (/ · \d+\+ /.test(c.mercado)) return "NBA: jogadores";
  if (/^Vitória /.test(c.mercado)) return "NBA: vencedor";
  if (/^Handicap /.test(c.mercado)) return "NBA: handicap";
  if (/^.+?:\s*(mais|menos) de/i.test(c.mercado) && !/^total do jogo/i.test(c.mercado)) return "NBA: pontos do time";
  return "NBA: total do jogo";
}

export type PausaMercado = { tipo: string; resolvidos: number; acerto: number; chanceMedia: number };
/** Tipos de mercado que vêm acertando bem menos do que prometem (no histórico dado). */
export function mercadosPausados(itens: { esporte: Esporte; mercado: string; chance: number; resultado: "ganhou" | "perdeu" | "anulada" | null }[], tipoFutebol: (m: string) => string): PausaMercado[] {
  const por = new Map<string, { ok: number; n: number; soma: number }>();
  for (const x of itens) {
    if (x.resultado !== "ganhou" && x.resultado !== "perdeu") continue;
    const t = tipoCerteira(x, tipoFutebol), a = por.get(t) ?? { ok: 0, n: 0, soma: 0 };
    a.n++; a.soma += x.chance; if (x.resultado === "ganhou") a.ok++;
    por.set(t, a);
  }
  return [...por].map(([tipo, a]) => ({ tipo, resolvidos: a.n, acerto: Math.round(a.ok / a.n * 1000) / 10, chanceMedia: Math.round(a.soma / a.n * 10) / 10 }))
    .filter((x) => x.resolvidos >= MIN_RESOLVIDOS_PAUSA && x.acerto < x.chanceMedia - QUEDA_PAUSA).sort((a, b) => (a.acerto - a.chanceMedia) - (b.acerto - b.chanceMedia));
}

/** Tira os tipos pausados e o que a Pinnacle contradiz; marca a chance da Pinnacle quando ela tem o mercado. */
export function filtrarCertas(cands: CandidatoDia[], pausados: Set<string>, pinnacle: Map<string, number>, tipoFutebol: (m: string) => string): CandidatoDia[] {
  return cands.flatMap((c) => {
    if (pausados.has(tipoCerteira(c, tipoFutebol))) return [];
    const p = pinnacle.get(`${c.esporte}:${c.fixture}:${c.mercado}`);
    if (p === undefined) return [c];
    return c.chance - p > DIFERENCA_MAX_PINNACLE ? [] : [{ ...c, pinnacle: p }];
  });
}

/** Acerto, chance prometida e ROI por tipo de mercado (para a IA dar peso ao que mais acerta). */
export type DesempenhoTipo = { tipo: string; resolvidos: number; acerto: number; chanceMedia: number; roi: number | null };
export function desempenhoPorTipo(itens: { esporte: Esporte; mercado: string; chance: number; odd?: number; resultado: "ganhou" | "perdeu" | "anulada" | null }[], tipoFutebol: (m: string) => string): DesempenhoTipo[] {
  const por = new Map<string, { ok: number; n: number; soma: number; lucro: number; comOdd: number }>();
  for (const x of itens) {
    if (x.resultado !== "ganhou" && x.resultado !== "perdeu") continue;
    const t = tipoCerteira(x, tipoFutebol), a = por.get(t) ?? { ok: 0, n: 0, soma: 0, lucro: 0, comOdd: 0 };
    a.n++; a.soma += x.chance;
    if (x.resultado === "ganhou") a.ok++;
    if (x.odd && x.odd > 1) { a.comOdd++; a.lucro += x.resultado === "ganhou" ? x.odd - 1 : -1; }
    por.set(t, a);
  }
  return [...por].map(([tipo, a]) => ({ tipo, resolvidos: a.n, acerto: Math.round(a.ok / a.n * 1000) / 10, chanceMedia: Math.round(a.soma / a.n * 10) / 10,
    roi: a.comOdd ? Math.round(a.lucro / a.comOdd * 1000) / 10 : null })).sort((a, b) => (b.acerto - b.chanceMedia) - (a.acerto - a.chanceMedia));
}

// ---------- "💰 3 Múltiplas" (pedido do usuário em 15/12/2026) ----------
/**
 * Três múltiplas por dia (futebol e NBA juntos) com odd total entre 1,75 e 2,30, de 2 ou 3 pernas, sem repetir jogo
 * entre elas. Cada perna: chance do app (corrigida pela calibração) 70%+, EV 5%+, odd 1,15–1,60. Com odd 1,75+, acertar
 * 2 das 3 já fecha o dia no lucro — a ideia é perder pouco nos dias ruins e ganhar com frequência.
 */
export const ODD_MIN_TRES = 1.75, ODD_MAX_TRES = 2.3, CHANCE_PERNA_TRES = 70, ODD_PERNA_TRES_MIN = 1.15, ODD_PERNA_TRES_MAX = 1.6, QTD_TRES = 3;

export function montarTresMultiplas(cands: CandidatoDia[], existentes: PalpiteDia[] = []): PalpiteDia[] {
  const out = [...existentes];
  const chave = (c: Pick<CandidatoDia, "esporte" | "fixture">) => `${c.esporte}:${c.fixture}`;
  const usados = new Set(out.flatMap((p) => p.pernas.map(chave)));
  while (out.length < QTD_TRES) {
    // A melhor perna de cada jogo livre (as 30 de maior chance), para a busca não explodir.
    const porJogo = new Map<string, CandidatoDia>();
    for (const c of cands) {
      if (usados.has(chave(c)) || c.odd < ODD_PERNA_TRES_MIN || c.odd > ODD_PERNA_TRES_MAX || c.chance < CHANCE_PERNA_TRES || !temValor(c.ev)) continue;
      const a = porJogo.get(chave(c));
      if (!a || c.chance > a.chance) porJogo.set(chave(c), c);
    }
    const pool = [...porJogo.values()].sort((a, b) => b.chance - a.chance).slice(0, 30)
      // multiplaNaFaixa separa jogos por `fixture`; ids da ESPN e da API-Football não colidem na prática, mas a chave junta o esporte.
      .map((c) => ({ ...c, fixtureOriginal: c.fixture, fixture: c.esporte === "nba" ? -c.fixture : c.fixture }));
    const m = multiplaNaFaixa(pool, ODD_MIN_TRES, ODD_MAX_TRES, 3);
    if (!m) break;
    const pernas = m.pernas.map(({ fixtureOriginal, ...c }) => ({ ...c, fixture: fixtureOriginal }));
    for (const p of pernas) usados.add(chave(p));
    out.push({ tipo: "multipla", pernas, odd: m.odd, chance: m.chance });
  }
  return out;
}

/**
 * Cenário do dia apostando 1 unidade em cada múltipla (pernas independentes): chance de fechar no lucro, de perder
 * as três, e o lucro esperado em unidades.
 */
export function cenarioTres(ms: { odd: number; chance: number }[]): { chanceLucro: number; chancePerderTudo: number; lucroEsperado: number } | null {
  if (!ms.length) return null;
  let dist = new Map<number, number>([[0, 1]]);
  for (const m of ms) {
    const p = m.chance / 100, prox = new Map<number, number>();
    for (const [lucro, q] of dist) {
      const g = Math.round((lucro + m.odd - 1) * 100) / 100, l = Math.round((lucro - 1) * 100) / 100;
      prox.set(g, (prox.get(g) ?? 0) + q * p);
      prox.set(l, (prox.get(l) ?? 0) + q * (1 - p));
    }
    dist = prox;
  }
  let lucro = 0, esperado = 0;
  for (const [v, q] of dist) { if (v > 0) lucro += q; esperado += v * q; }
  const perderTudo = ms.reduce((s, m) => s * (1 - m.chance / 100), 1);
  return { chanceLucro: Math.round(lucro * 1000) / 10, chancePerderTudo: Math.round(perderTudo * 1000) / 10, lucroEsperado: Math.round(esperado * 100) / 100 };
}

/** Resumo do histórico por dia: dias no lucro, lucro total e ROI (1 unidade por múltipla; anuladas e pendentes fora). */
export function resumoTres(dias: { data: string; multiplas: { odd: number; resultado: "ganhou" | "perdeu" | "anulada" | null }[] }[]) {
  let resolvidas = 0, ganhas = 0, lucro = 0, diasFechados = 0, diasLucro = 0, piorDia = 0;
  for (const d of dias) {
    const r = d.multiplas.filter((m) => m.resultado === "ganhou" || m.resultado === "perdeu");
    if (!r.length) continue;
    const l = r.reduce((s, m) => s + (m.resultado === "ganhou" ? m.odd - 1 : -1), 0);
    resolvidas += r.length; ganhas += r.filter((m) => m.resultado === "ganhou").length; lucro += l;
    if (r.length === d.multiplas.filter((m) => m.resultado !== "anulada").length) { diasFechados++; if (l > 0) diasLucro++; piorDia = Math.min(piorDia, l); }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { resolvidas, ganhas, acerto: resolvidas ? Math.round(ganhas / resolvidas * 1000) / 10 : null, lucro: r2(lucro), roi: resolvidas ? Math.round(lucro / resolvidas * 1000) / 10 : null,
    diasFechados, diasLucro, piorDia: r2(piorDia) };
}

/** Múltipla de 3 jogos com odd total 7,5+ (pedido do usuário, 15/12/2026), separada das 3 múltiplas. */
export const ODD_MIN_ALTA = 7.5, ODD_MAX_ALTA = 12, CHANCE_PERNA_ALTA = 45, ODD_PERNA_ALTA_MIN = 1.6, ODD_PERNA_ALTA_MAX = 3.5;

/**
 * Exatamente 3 pernas de jogos diferentes, odd total 7,5–12, cada uma com chance 45%+, EV 5%+ e odd 1,60–3,50;
 * escolhe a maior chance conjunta (busca completa entre até 3 pernas por jogo, 60 no total). Primeiro tenta sem os
 * jogos de `evitar` (os das 3 múltiplas), depois com eles.
 */
export function montarMultiplaAlta(cands: CandidatoDia[], evitar: Set<string> = new Set(),
  regra: { chanceMin: number; oddMin: number; oddMax: number; valor: boolean } = { chanceMin: CHANCE_PERNA_ALTA, oddMin: ODD_PERNA_ALTA_MIN, oddMax: ODD_PERNA_ALTA_MAX, valor: true }): PalpiteDia | null {
  const chave = (c: CandidatoDia) => `${c.esporte}:${c.fixture}`;
  const montar = (lista: CandidatoDia[]): PalpiteDia | null => {
    const porJogo = new Map<string, CandidatoDia[]>();
    for (const c of lista) {
      if (c.odd < regra.oddMin || c.odd > regra.oddMax || c.chance < regra.chanceMin || (regra.valor && !temValor(c.ev))) continue;
      porJogo.set(chave(c), [...(porJogo.get(chave(c)) ?? []), c]);
    }
    const pool = [...porJogo.values()].flatMap((v) => v.sort((a, b) => b.chance - a.chance).slice(0, 3)).sort((a, b) => b.chance - a.chance).slice(0, 60);
    let melhor: { pernas: CandidatoDia[]; odd: number; chance: number } | null = null;
    for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i]!, b = pool[j]!;
      if (chave(a) === chave(b)) continue;
      for (let k = j + 1; k < pool.length; k++) {
        const c = pool[k]!;
        if (chave(c) === chave(a) || chave(c) === chave(b)) continue;
        const odd = Math.round(a.odd * b.odd * c.odd * 100) / 100;
        if (odd < ODD_MIN_ALTA || odd > ODD_MAX_ALTA) continue;
        const chance = a.chance * b.chance * c.chance / 10_000;
        if (!melhor || chance > melhor.chance + 1e-9) melhor = { pernas: [a, b, c], odd, chance };
      }
    }
    return melhor ? { tipo: "multipla", pernas: melhor.pernas, odd: melhor.odd, chance: Math.round(melhor.chance * 10) / 10 } : null;
  };
  return montar(cands.filter((c) => !evitar.has(chave(c)))) ?? montar(cands);
}

/** Par/ímpar de gols é sorte pura (nenhum modelo prevê): fora das múltiplas 7,5+ desde 30/12/2026. */
export const semParImpar = <T extends { mercado: string }>(cs: T[]) => cs.filter((c) => !/^gols:\s*(par|[ií]mpar)\b/i.test(c.mercado.trim()));

/**
 * Monta a 7,5+ em cada casa (todas as pernas na mesma casa, porque múltipla não mistura casas) e fica com a de maior
 * chance de bater (empate: maior odd). `odds` = odd de cada candidato na Velvet e na 1win (mesma ordem de `cands`).
 */
export function montarAltaMelhorCasa(cands: CandidatoDia[], odds: { velvet: number | null; w1: number | null }[], evitar: Set<string> = new Set(),
  regra?: Parameters<typeof montarMultiplaAlta>[2]): PalpiteDia | null {
  const comOdd = (casa: "velvet" | "w1") => cands.flatMap((c, i) => {
    const odd = odds[i]?.[casa];
    return odd && odd > 1 ? [{ ...c, odd, ev: Math.round((c.chance / 100 * odd - 1) * 100) }] : [];
  });
  const opcoes: PalpiteDia[] = [];
  const p99 = montarMultiplaAlta(cands, evitar, regra); if (p99) opcoes.push({ ...p99, casa: "99play" });
  const pv = montarMultiplaAlta(comOdd("velvet"), evitar, regra); if (pv) opcoes.push({ ...pv, casa: "Velvet" });
  const pw = montarMultiplaAlta(comOdd("w1"), evitar, regra); if (pw) opcoes.push({ ...pw, casa: "1win" });
  return opcoes.sort((a, b) => b.chance - a.chance || b.odd - a.odd)[0] ?? null;
}

/* ───────────── Cobertura da múltipla odd 7,5+ (pedido do usuário, 15/12/2026) ───────────── */

/** NBA num placar: totais/pontos de time (`acertouNBA`), "Vitória Time" e "Handicap Time ±L"; null = mercado desconhecido ou devolução. */
export function acertouNBAPlacar(mercado: string, casa: string, fora: string, pc: number, pf: number): boolean | null {
  const v = mercado.trim().match(/^vit[oó]ria (.+)$/i);
  if (v) return mesmoTime(v[1]!, casa) ? pc > pf : mesmoTime(v[1]!, fora) ? pf > pc : null;
  const h = mercado.trim().match(/^handicap (.+) ([+-]\d+(?:[.,]\d+)?)$/i);
  if (h) {
    const l = Number(h[2]!.replace(",", "."));
    const saldo = mesmoTime(h[1]!, casa) ? pc - pf + l : mesmoTime(h[1]!, fora) ? pf - pc + l : null;
    return saldo === null || saldo === 0 ? null : saldo > 0;
  }
  return acertouNBA(mercado, casa, fora, pc, pf);
}

/**
 * Como `x` se comporta frente à perna, olhando todos os placares possíveis do jogo:
 * total = sempre que a perna perde, `x` ganha; parcial = `x` só ganha quando a perna perde, mas não em todos esses casos.
 * null quando não dá para saber (mercado que o app não confere pelo placar) ou quando `x` não ajuda.
 */
/**
 * Em quais combinações perna × `x` os placares possíveis do jogo caem: ww = as duas ganham, wl = perna ganha e x perde,
 * lw = perna perde e x ganha, ll = as duas perdem. null quando o app não confere algum dos dois pelo placar.
 */
export function relacaoMercados(perna: Pick<CandidatoDia, "esporte" | "fixture" | "jogo" | "mercado">, x: Pick<CandidatoDia, "esporte" | "fixture" | "mercado">): { ww: boolean; wl: boolean; lw: boolean; ll: boolean } | null {
  if (perna.esporte !== x.esporte || perna.fixture !== x.fixture || perna.mercado === x.mercado) return null;
  const r = { ww: false, wl: false, lw: false, ll: false };
  const olhar = (p: boolean | null, q: boolean | null) => {
    if (p === null || q === null) return;
    if (p && q) r.ww = true; else if (p) r.wl = true; else if (q) r.lw = true; else r.ll = true;
  };
  if (perna.esporte === "futebol") {
    const esc = (m: string) => { const e = m.match(/^Escanteios: (Mais|Menos) de ([\d.]+)$/); return e ? { mais: e[1] === "Mais", l: Number(e[2]) } : null; };
    const a = esc(perna.mercado), b = esc(x.mercado);
    if (a || b) {
      if (!a || !b) return null;
      for (let k = 0; k <= 30; k++) olhar(a.mais ? k > a.l : k < a.l, b.mais ? k > b.l : k < b.l);
    } else {
      const [casa, fora] = perna.jogo.split(" × ");
      if (!casa || !fora) return null;
      for (let gc = 0; gc <= 8; gc++) for (let gf = 0; gf <= 8; gf++) {
        const p = acertouFutebol(perna.mercado, casa, fora, gc, gf), q = acertouFutebol(x.mercado, casa, fora, gc, gf);
        if (p === null || q === null) return null;
        olhar(p, q);
      }
    }
  } else {
    const [fora, casa] = perna.jogo.split(" @ ");
    if (!casa || !fora) return null;
    if (acertouNBAPlacar(perna.mercado, casa, fora, 110, 105.5) === null && acertouNBAPlacar(perna.mercado, casa, fora, 111, 104) === null) return null;
    if (acertouNBAPlacar(x.mercado, casa, fora, 110, 105.5) === null && acertouNBAPlacar(x.mercado, casa, fora, 111, 104) === null) return null;
    // NBA não termina empatada (prorrogação).
    for (let pc = 70; pc <= 170; pc++) for (let pf = 70; pf <= 170; pf++) if (pc !== pf) olhar(acertouNBAPlacar(perna.mercado, casa, fora, pc, pf), acertouNBAPlacar(x.mercado, casa, fora, pc, pf));
  }
  return r.ww || r.wl || r.lw || r.ll ? r : null;
}

/**
 * Como `x` se comporta frente à perna, olhando todos os placares possíveis do jogo:
 * total = sempre que a perna perde, `x` ganha; parcial = `x` só ganha quando a perna perde, mas não em todos esses casos.
 * null quando não dá para saber (mercado que o app não confere pelo placar) ou quando `x` não ajuda.
 */
export function tipoCobertura(perna: Pick<CandidatoDia, "esporte" | "fixture" | "jogo" | "mercado">, x: Pick<CandidatoDia, "esporte" | "fixture" | "mercado">): "total" | "parcial" | null {
  const r = relacaoMercados(perna, x);
  if (!r || !r.lw) return null;
  if (!r.ll) return "total";
  return r.ww ? null : "parcial";
}

export type CoberturaAlta = { perna: string; jogo: string; esporte: Esporte; chancePerna: number; tipo: "total" | "parcial"; aposta: CandidatoDia };

/**
 * Até 3 apostas simples que cobrem a múltipla odd 7,5+ (uma por jogo dela): no mesmo jogo, o mercado com odd real que
 * ganha quando a perna perde. Prefere a cobertura total; entre iguais, a de maior retorno esperado (chance × odd).
 */
export function coberturasDaAlta(alta: PalpiteDia, cands: CandidatoDia[]): CoberturaAlta[] {
  const out: CoberturaAlta[] = [];
  for (const perna of alta.pernas) {
    let melhor: { c: CandidatoDia; tipo: "total" | "parcial" } | null = null;
    for (const c of cands) {
      if (c.esporte !== perna.esporte || c.fixture !== perna.fixture || c.odd < 1.2) continue;
      const tipo = tipoCobertura(perna, c);
      if (!tipo) continue;
      const melhorQue = !melhor || (tipo === "total" && melhor.tipo === "parcial") || (tipo === melhor.tipo && c.chance * c.odd > melhor.c.chance * melhor.c.odd);
      if (melhorQue) melhor = { c, tipo };
    }
    if (melhor) out.push({ perna: perna.mercado, jogo: perna.jogo, esporte: perna.esporte, chancePerna: perna.chance, tipo: melhor.tipo, aposta: melhor.c });
  }
  return out;
}

/**
 * Valores das coberturas para que, se cair 1 jogo coberto, a cobertura dele devolva `recuperar` (0–1) de tudo que foi
 * apostado (principal + coberturas): h_i × odd_i = recuperar × (S + T). Sem solução quando recuperar × Σ1/odd ≥ 1.
 */
export function valoresCobertura(principal: number, odds: number[], recuperar: number): number[] | null {
  const soma = odds.reduce((s, o) => s + 1 / o, 0);
  if (!odds.length || recuperar <= 0) return odds.map(() => 0);
  if (recuperar * soma >= 0.98) return null;
  const total = principal * recuperar * soma / (1 - recuperar * soma);
  return odds.map((o) => Math.round(recuperar * (principal + total) / o * 100) / 100);
}
/** Maior "recuperar" possível (em passos de 5%) para essas odds. */
export const maxRecuperar = (odds: number[]) => { const s = odds.reduce((t, o) => t + 1 / o, 0); return s ? Math.min(1, Math.floor(0.97 / s * 20) / 20) : 0; };

/**
 * Cenário da múltipla com as coberturas (pernas independentes; cobertura parcial ganha com chance própria/(1 − chance da perna)
 * quando a perna perde). Devolve chance de terminar no prejuízo, lucro esperado, lucro se tudo bater e o pior resultado.
 */
export function cenarioCobertura(alta: { odd: number; pernas: { chance: number; mercado: string }[] }, principal: number,
  covers: { perna: string; tipo: "total" | "parcial"; odd: number; chance: number; valor: number }[]) {
  let dist: { p: number; ganhou: boolean; retorno: number }[] = [{ p: 1, ganhou: true, retorno: 0 }];
  for (const perna of alta.pernas) {
    const pw = perna.chance / 100;
    const cv = covers.find((c) => c.perna === perna.mercado);
    const pCobre = !cv ? 0 : cv.tipo === "total" ? 1 : Math.min(1, cv.chance / 100 / Math.max(1e-9, 1 - pw));
    const prox: typeof dist = [];
    for (const d of dist) {
      prox.push({ p: d.p * pw, ganhou: d.ganhou, retorno: d.retorno });
      if (cv) prox.push({ p: d.p * (1 - pw) * pCobre, ganhou: false, retorno: d.retorno + cv.valor * cv.odd });
      prox.push({ p: d.p * (1 - pw) * (1 - pCobre), ganhou: false, retorno: d.retorno });
    }
    dist = prox;
  }
  const gasto = principal + covers.reduce((s, c) => s + c.valor, 0);
  return resumoLucros(dist.filter((d) => d.p > 1e-12).map((d) => ({ p: d.p, l: d.retorno + (d.ganhou ? principal * alta.odd : 0) - gasto })), gasto, principal * alta.odd - gasto);
}

function resumoLucros(lucros: { p: number; l: number }[], gasto: number, seTudoBater: number) {
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    gasto: r(gasto),
    seTudoBater: r(seTudoBater),
    chancePrejuizo: Math.round(lucros.filter((x) => x.l < -1e-9).reduce((s, x) => s + x.p, 0) * 1000) / 10,
    chancePerderTudo: Math.round(lucros.filter((x) => x.l <= -gasto + 1e-9).reduce((s, x) => s + x.p, 0) * 1000) / 10,
    lucroEsperado: r(lucros.reduce((s, x) => s + x.p * x.l, 0)),
    pior: r(Math.min(...lucros.map((x) => x.l))),
  };
}

/** As 3 duplas da múltipla de 3 jogos (sistema "2 de 3"): pares de pernas com a odd multiplicada. */
export function duplasDaMultipla(alta: { pernas: { mercado: string; odd: number; jogo: string }[] }): { pernas: [number, number]; odd: number }[] {
  const out: { pernas: [number, number]; odd: number }[] = [];
  for (let i = 0; i < alta.pernas.length; i++) for (let j = i + 1; j < alta.pernas.length; j++)
    out.push({ pernas: [i, j], odd: Math.round(alta.pernas[i]!.odd * alta.pernas[j]!.odd * 100) / 100 });
  return out;
}

/** Cenário da múltipla + duplas (pernas independentes): cada dupla paga quando os dois jogos dela batem. */
export function cenarioDuplas(alta: { odd: number; pernas: { chance: number }[] }, principal: number, duplas: { pernas: [number, number]; odd: number; valor: number }[]) {
  const n = alta.pernas.length;
  const gasto = principal + duplas.reduce((s, d) => s + d.valor, 0);
  const lucros: { p: number; l: number }[] = [];
  for (let m = 0; m < 1 << n; m++) {
    let p = 1;
    for (let i = 0; i < n; i++) p *= m & (1 << i) ? alta.pernas[i]!.chance / 100 : 1 - alta.pernas[i]!.chance / 100;
    if (p <= 1e-12) continue;
    const todas = m === (1 << n) - 1;
    const ret = (todas ? principal * alta.odd : 0) + duplas.filter((d) => d.pernas.every((i) => m & (1 << i))).reduce((s, d) => s + d.valor * d.odd, 0);
    lucros.push({ p, l: ret - gasto });
  }
  return resumoLucros(lucros, gasto, principal * alta.odd + duplas.reduce((s, d) => s + d.valor * d.odd, 0) - gasto);
}

/* ───────────── Múltipla odd 7,5+ só pelas odds (pedido do usuário, 15/12/2026) ───────────── */

/** Pernas da múltipla "só pelas odds": odd 1,80–3,20 cada (sem chance mínima do app e sem exigir valor). */
export const REGRA_ALTA_ODDS = { chanceMin: 0, oddMin: 1.8, oddMax: 3.2, valor: false };

/** Mercado que é o lado oposto exato de outro pelo nome (Mais × Menos na mesma linha, sim × não, par × ímpar, marca × não marca, vitória × vitória e handicaps espelhados da NBA). */
function opostoPeloNome(m: string, esporte: Esporte): string[] {
  const out: string[] = [];
  const mm = m.match(/^(.*?)(Mais|Menos|mais|menos)( de .+)$/);
  if (mm) out.push(`${mm[1]}${({ Mais: "Menos", Menos: "Mais", mais: "menos", menos: "mais" } as Record<string, string>)[mm[2]!]}${mm[3]}`);
  if (m === "Ambos marcam: sim") out.push("Ambos marcam: não");
  if (m === "Ambos marcam: não") out.push("Ambos marcam: sim");
  if (m === "Gols: par") out.push("Gols: ímpar");
  if (m === "Gols: ímpar") out.push("Gols: par");
  const nm = m.match(/^(.+) não marca$/); if (nm) out.push(`${nm[1]} marca`);
  const sm = m.match(/^(.+) marca$/); if (sm && !m.endsWith(" não marca")) out.push(`${sm[1]} não marca`);
  return esporte === "nba" ? out : out;
}

/**
 * Chance de cada mercado só pela odd, sem o modelo do app (pedido do usuário): Pinnacle sem margem quando ela tem o
 * mercado; senão a odd da 99play sem a margem, dividindo com o lado oposto do mesmo jogo (1x2 com os três; vencedor e
 * handicap espelhado da NBA); sem lado oposto, 1/odd menos 6% de margem. `ev` = chance × odd − 1 (em %).
 */
export function chancesPelasOdds(cands: CandidatoDia[], pinnacle: Map<string, number> = new Map()): CandidatoDia[] {
  const porJogo = new Map<string, Map<string, CandidatoDia>>();
  for (const c of cands) {
    const k = `${c.esporte}:${c.fixture}`;
    const g = porJogo.get(k) ?? new Map<string, CandidatoDia>();
    if (!g.has(c.mercado)) g.set(c.mercado, c);
    porJogo.set(k, g);
  }
  const out: CandidatoDia[] = [];
  for (const g of porJogo.values()) for (const c of g.values()) {
    let chance: number | null = pinnacle.get(`${c.esporte}:${c.fixture}:${c.mercado}`) ?? null;
    if (chance === null) {
      let lados: CandidatoDia[] | null = null;
      if (c.esporte === "futebol" && (c.mercado === "Empate" || c.mercado.startsWith("Vitória ")) && !c.mercado.includes(" e ")) {
        const [casa, fora] = c.jogo.split(" × ");
        const tres = [g.get(`Vitória ${casa}`), g.get("Empate"), g.get(`Vitória ${fora}`)];
        if (tres.every(Boolean)) lados = tres as CandidatoDia[];
      } else if (c.esporte === "nba" && c.mercado.startsWith("Vitória ")) {
        const [fora, casa] = c.jogo.split(" @ ");
        const outro = [...g.values()].find((x) => x.mercado.startsWith("Vitória ") && x.mercado !== c.mercado && (mesmoTime(x.mercado.slice(8), casa ?? "") || mesmoTime(x.mercado.slice(8), fora ?? "")));
        if (outro) lados = [c, outro];
      } else if (c.esporte === "nba" && /^Handicap /i.test(c.mercado)) {
        const h = c.mercado.match(/^Handicap (.+) ([+-])(\d+(?:[.,]\d+)?)$/i);
        const outro = h && [...g.values()].find((x) => { const y = x.mercado.match(/^Handicap (.+) ([+-])(\d+(?:[.,]\d+)?)$/i); return !!y && y[1] !== h[1] && y[2] !== h[2] && y[3] === h[3]; });
        if (outro) lados = [c, outro];
      } else {
        const outro = opostoPeloNome(c.mercado, c.esporte).map((n) => g.get(n)).find(Boolean);
        if (outro) lados = [c, outro];
      }
      if (lados) {
        const inv = lados.map((x) => 1 / x.odd), soma = inv.reduce((t, x) => t + x, 0);
        chance = (1 / c.odd) / soma * 100;
      } else chance = 100 / c.odd / 1.06;
    }
    const ch = Math.round(chance * 10) / 10;
    out.push({ ...c, chance: ch, ev: Math.round((ch / 100 * c.odd - 1) * 100) });
  }
  return out;
}

/* ───────────── Múltipla espelho (pedido do usuário, 15/12/2026, com o exemplo de cupom) ───────────── */

/**
 * Segunda múltipla com os mesmos 3 jogos: num deles o lado contrário (ganha quando a perna perde) e, nos outros, uma
 * versão mais segura da perna (ganha sempre que ela ganha e mais vezes, ex.: Menos de 223,5 → Menos de 229,5;
 * Vitória X → X ou empate). Assim o jogo virado divide os resultados entre as duas múltiplas.
 */
export type EspelhoAlta = { pernas: CandidatoDia[]; odd: number; chance: number; virada: number };

export function espelhoDaAlta(alta: PalpiteDia, cands: CandidatoDia[]): EspelhoAlta | null {
  const valor = (c: CandidatoDia) => c.chance * c.odd;
  // Linha mais segura: com valor (chance × odd ≥ 1) primeiro; entre elas, a de maior retorno esperado.
  const comValor = (c: CandidatoDia) => (valor(c) >= 100 ? 1 : 0);
  const seguras = alta.pernas.map((p) => cands.filter((c) => c.odd >= 1.25 && c.odd <= 1.85 && c.odd < p.odd)
    .filter((c) => { const r = relacaoMercados(p, c); return !!r && !r.wl && r.lw; })
    .sort((a, b) => comValor(b) - comValor(a) || valor(b) - valor(a))[0] ?? null);
  const contrarias = alta.pernas.map((p) => cands.filter((c) => c.odd >= 1.3)
    .filter((c) => { const r = relacaoMercados(p, c); return !!r && r.lw && !r.ll; })
    .sort((a, b) => { const ra = relacaoMercados(p, a)!, rb = relacaoMercados(p, b)!; return Number(ra.ww) - Number(rb.ww) || valor(b) - valor(a); })[0] ?? null);
  let melhor: { e: EspelhoAlta; nota: number } | null = null;
  for (let k = 0; k < alta.pernas.length; k++) {
    const pernas = alta.pernas.map((_, i) => (i === k ? contrarias[i] : seguras[i]));
    if (pernas.some((x) => !x)) continue;
    const ps = pernas as CandidatoDia[];
    const odd = Math.round(ps.reduce((t, x) => t * x.odd, 1) * 100) / 100;
    if (odd < 2) continue;
    const e: EspelhoAlta = { pernas: ps, odd, chance: Math.round(ps.reduce((t, x) => t * x.chance / 100, 1) * 1000) / 10, virada: k };
    const c = cenarioEspelho(alta, e, 1, 1);
    // Nota: chance de pelo menos uma pagar + retorno esperado das duas (em pontos de %) + bônus quando o jogo virado é o
    // último a começar — os outros já terminaram antes dele e, se bateram, uma das duas paga com certeza (dá para decidir/travar).
    const ultimo = alta.pernas.every((p, i) => i === k || Date.parse(p.hora) <= Date.parse(alta.pernas[k]!.hora));
    const nota = (100 - c.chancePerderTudo) + c.lucroEsperado / 2 * 100 + (ultimo ? 8 : 0);
    if (!melhor || nota > melhor.nota) melhor = { e, nota };
  }
  return melhor?.e ?? null;
}

/**
 * Cenário das duas múltiplas juntas (jogos independentes entre si; dentro do jogo, a relação entre os mercados):
 * jogo virado = perna ou contrário (com a sobreposição quando existe); demais = perna ⊂ versão segura.
 */
export function cenarioEspelho(alta: { odd: number; pernas: { chance: number }[] }, esp: { odd: number; virada: number; pernas: { chance: number }[] }, valorPrincipal: number, valorEspelho: number) {
  // Por jogo: [as duas ganham, só a principal, só o espelho, nenhuma]
  const estados = alta.pernas.map((p, i) => {
    const pw = p.chance / 100, e = esp.pernas[i]!.chance / 100;
    if (i === esp.virada) {
      const ov = Math.max(0, pw + e - 1);
      return [ov, pw - ov, Math.max(0, 1 - pw), 0];
    }
    const s = Math.max(e, pw);
    return [pw, 0, s - pw, 1 - s];
  });
  const gasto = valorPrincipal + valorEspelho;
  const lucros: { p: number; l: number }[] = [];
  const rec = (i: number, p: number, mainOk: boolean, espOk: boolean) => {
    if (p <= 1e-12) return;
    if (i === estados.length) { lucros.push({ p, l: (mainOk ? valorPrincipal * alta.odd : 0) + (espOk ? valorEspelho * esp.odd : 0) - gasto }); return; }
    const [ww, wo, ow, oo] = estados[i]!;
    rec(i + 1, p * ww!, mainOk, espOk); rec(i + 1, p * wo!, mainOk, false); rec(i + 1, p * ow!, false, espOk); rec(i + 1, p * oo!, false, false);
  };
  rec(0, 1, true, true);
  const r = resumoLucros(lucros, gasto, valorPrincipal * alta.odd - gasto);
  return { ...r, chanceEspelho: Math.round(lucros.filter((x) => x.l > -gasto + 1e-9 && x.l < valorPrincipal * alta.odd - gasto - 1e-9).reduce((t, x) => t + x.p, 0) * 1000) / 10 };
}

/**
 * Travar o lucro (pedido do usuário "melhorar ainda mais", 15/12/2026): quando só falta um jogo da múltipla e ele ainda
 * não começou, apostar no lado contrário dele h = retorno ÷ odd do contrário garante o mesmo resultado nos dois casos.
 */
export function travarLucro(retorno: number, gasto: number, oddContrario: number): { aposta: number; lucro: number } {
  const aposta = Math.round(retorno / oddContrario * 100) / 100;
  return { aposta, lucro: Math.round((retorno - gasto - aposta) * 100) / 100 };
}

/** A única perna que falta (as outras ganharam) e que ainda não começou; null em qualquer outro caso. */
export function pernaQueFalta<T extends { hora: string; resultado: "ganhou" | "perdeu" | "anulada" | null }>(pernas: T[], agora = Date.now()): T | null {
  const abertas = pernas.filter((p) => p.resultado === null);
  if (abertas.length !== 1 || pernas.some((p) => p.resultado === "perdeu" || p.resultado === "anulada")) return null;
  return Date.parse(abertas[0]!.hora) > agora ? abertas[0]! : null;
}

/** Melhor lado contrário de uma perna (ganha sempre que ela perde; sem sobreposição primeiro; maior odd). */
export function contrarioDaPerna(perna: CandidatoDia, cands: CandidatoDia[]): CandidatoDia | null {
  const ops = cands.flatMap((c) => { const r = relacaoMercados(perna, c); return r && r.lw && !r.ll && c.odd > 1.01 ? [{ c, ww: r.ww }] : []; });
  ops.sort((a, b) => Number(a.ww) - Number(b.ww) || b.c.odd - a.c.odd);
  return ops[0]?.c ?? null;
}

/**
 * Cobertura com espelho medida nos dias já fechados (16/12/2026): só a principal (1 unidade) × principal + espelho
 * (1 unidade em cada, "mesmo valor") e × espelho que empata o dia (principal ÷ (odd − 1)). Só dias em que as duas
 * foram conferidas.
 */
export function resumoEspelho(dias: { principal?: { odd: number; resultado: "ganhou" | "perdeu" | "anulada" | null } | undefined; espelho?: { odd: number; resultado: "ganhou" | "perdeu" | "anulada" | null } | undefined }[]) {
  const ok = (r: string | null | undefined) => r === "ganhou" || r === "perdeu";
  const xs = dias.filter((d) => d.principal && d.espelho && ok(d.principal.resultado) && ok(d.espelho.resultado));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const ret = (m: { odd: number; resultado: string | null }, v: number) => (m.resultado === "ganhou" ? v * m.odd : 0);
  const sem = xs.map((d) => ret(d.principal!, 1) - 1);
  const igual = xs.map((d) => ret(d.principal!, 1) + ret(d.espelho!, 1) - 2);
  const empata = xs.map((d) => { const v = 1 / Math.max(0.01, d.espelho!.odd - 1); return ret(d.principal!, 1) + ret(d.espelho!, v) - 1 - v; });
  const res = (l: number[]) => ({ lucro: r2(l.reduce((s, x) => s + x, 0)), diasLucro: l.filter((x) => x > 1e-9).length, pior: l.length ? r2(Math.min(...l)) : 0 });
  return { dias: xs.length, principalBateu: xs.filter((d) => d.principal!.resultado === "ganhou").length, espelhoBateu: xs.filter((d) => d.espelho!.resultado === "ganhou").length,
    soPrincipal: res(sem), mesmoValor: res(igual), espelhoEmpata: res(empata) };
}

/* ───────────── Proteção cruzada da 7,5+ (pedido do usuário, 31/12/2026) ─────────────
 * Ideia do usuário: cada proteção é uma dupla com o LADO CONTRÁRIO de uma perna + uma LINHA MAIS SEGURA de outro jogo
 * da múltipla (ex.: "Time A menos de 115,5" + "Handicap time 2 +X"). Se cair um jogo, a proteção dele paga desde que a
 * linha segura do outro jogo bata (ela bate sempre que a perna original bate, e mais vezes). */
export type ProtecaoCruzada = { vira: number; segura: number; contrario: CandidatoDia; linhaSegura: CandidatoDia; odd: number; chance: number };

function segurasEContrarias(alta: PalpiteDia, cands: CandidatoDia[]) {
  const valor = (c: CandidatoDia) => c.chance * c.odd;
  const seguras = alta.pernas.map((p) => cands.filter((c) => c.odd >= 1.15 && c.odd < p.odd)
    .filter((c) => { const r = relacaoMercados(p, c); return !!r && !r.wl && r.lw; })
    .sort((a, b) => b.chance - a.chance || valor(b) - valor(a))[0] ?? null);
  const contrarias = alta.pernas.map((p) => cands.filter((c) => c.odd >= 1.3)
    .filter((c) => { const r = relacaoMercados(p, c); return !!r && r.lw && !r.ll; })
    .sort((a, b) => { const ra = relacaoMercados(p, a)!, rb = relacaoMercados(p, b)!; return Number(ra.ww) - Number(rb.ww) || valor(b) - valor(a); })[0] ?? null);
  return { seguras, contrarias };
}

/** Uma proteção por perna: contrário dela + a linha mais segura (de maior chance) de outro jogo da múltipla. */
export function protecoesCruzadas(alta: PalpiteDia, cands: CandidatoDia[]): ProtecaoCruzada[] {
  const { seguras, contrarias } = segurasEContrarias(alta, cands);
  const out: ProtecaoCruzada[] = [];
  alta.pernas.forEach((_, k) => {
    const c = contrarias[k];
    if (!c) return;
    const j = seguras.map((s, i) => ({ s, i })).filter((x) => x.i !== k && x.s).sort((a, b) => b.s!.chance - a.s!.chance)[0];
    if (!j) return;
    out.push({ vira: k, segura: j.i, contrario: c, linhaSegura: j.s!, odd: Math.round(c.odd * j.s!.odd * 100) / 100,
      chance: Math.round(c.chance / 100 * j.s!.chance / 100 * 1000) / 10 });
  });
  return out;
}

/**
 * Cenário da 7,5+ com as proteções cruzadas. Jogos independentes; dentro de cada jogo: a linha segura ganha sempre que a
 * perna ganha (e às vezes quando ela perde); o contrário ganha quando a perna perde (total) ou parte das vezes (parcial).
 */
export function cenarioCruzadas(alta: { odd: number; pernas: { chance: number }[] }, principal: number,
  prots: { vira: number; segura: number; odd: number; valor: number; chanceContrario: number; chanceSegura: number; contrarioTotal: boolean }[]) {
  type Estado = { p: number; leg: boolean; s: boolean; c: boolean };
  const estados = alta.pernas.map((perna, g): Estado[] => {
    const p = perna.chance / 100;
    const pS = prots.find((x) => x.segura === g)?.chanceSegura;
    const cv = prots.find((x) => x.vira === g);
    const sPerde = pS === undefined ? 0 : Math.min(1, Math.max(0, (pS / 100 - p) / Math.max(1e-9, 1 - p)));
    const cGanha = !cv ? 0 : Math.min(1, Math.max(0, (cv.chanceContrario / 100 - (1 - p)) / Math.max(1e-9, p)));
    const cPerde = !cv ? 0 : cv.contrarioTotal ? 1 : Math.min(1, cv.chanceContrario / 100 / Math.max(1e-9, 1 - p));
    return [
      { p: p * cGanha, leg: true, s: true, c: true }, { p: p * (1 - cGanha), leg: true, s: true, c: false },
      { p: (1 - p) * sPerde * cPerde, leg: false, s: true, c: true }, { p: (1 - p) * sPerde * (1 - cPerde), leg: false, s: true, c: false },
      { p: (1 - p) * (1 - sPerde) * cPerde, leg: false, s: false, c: true }, { p: (1 - p) * (1 - sPerde) * (1 - cPerde), leg: false, s: false, c: false },
    ].filter((e) => e.p > 1e-12);
  });
  const gasto = principal + prots.reduce((t, x) => t + x.valor, 0);
  const lucros: { p: number; l: number }[] = [];
  const rodar = (g: number, p: number, esc: Estado[]) => {
    if (g === estados.length) {
      const todas = esc.every((e) => e.leg);
      const ret = (todas ? principal * alta.odd : 0) + prots.filter((x) => esc[x.vira]!.c && esc[x.segura]!.s).reduce((t, x) => t + x.valor * x.odd, 0);
      lucros.push({ p, l: ret - gasto });
      return;
    }
    for (const e of estados[g]!) rodar(g + 1, p * e.p, [...esc, e]);
  };
  rodar(0, 1, []);
  // Se as 3 batem, as proteções quase sempre perdem (o contrário só ganha junto em mercados que se sobrepõem).
  return resumoLucros(lucros, gasto, principal * alta.odd - gasto);
}
