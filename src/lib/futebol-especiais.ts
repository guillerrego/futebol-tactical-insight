// Mercados especiais do futebol: gols no 1º tempo, escanteios e cartões. Regras puras.

/** Parte dos gols que sai no 1º tempo (média das principais ligas). */
export const FRACAO_GOLS_1T = 0.45;
/** Parte dos gols que sai no 2º tempo (o resto do jogo; 16/12/2026). */
export const FRACAO_GOLS_2T = 1 - FRACAO_GOLS_1T;
/** Jogos mínimos de cada time para estimar escanteios e cartões. */
export const MIN_JOGOS_ESPECIAIS = 5;

const fat = (n: number) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const poissonAte = (lam: number, k: number) => { let s = 0; for (let i = 0; i <= k; i++) s += Math.exp(-lam) * lam ** i / fat(i); return s; };
function normal(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const p = 0.3989423 * Math.exp((-x * x) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Gols no 1º tempo (Poisson com 45% dos gols esperados do jogo), linhas 0,5 a 2,5. */
export function mercadosPrimeiroTempo(lc: number, lf: number): { nome: string; prob: number }[] {
  if (!(lc > 0) || !(lf > 0)) return [];
  const lam = FRACAO_GOLS_1T * (lc + lf);
  return [0, 1, 2].flatMap((k) => {
    const menos = poissonAte(lam, k) * 100;
    return [{ nome: `1º tempo: Mais de ${k}.5 gols`, prob: r1(100 - menos) }, { nome: `1º tempo: Menos de ${k}.5 gols`, prob: r1(menos) }];
  });
}

/** Gols no 2º tempo (Poisson com 55% dos gols esperados do jogo), linhas 0,5 a 2,5 (16/12/2026, pedido do usuário). */
export function mercadosSegundoTempo(lc: number, lf: number): { nome: string; prob: number }[] {
  if (!(lc > 0) || !(lf > 0)) return [];
  const lam = FRACAO_GOLS_2T * (lc + lf);
  return [0, 1, 2].flatMap((k) => {
    const menos = poissonAte(lam, k) * 100;
    return [{ nome: `2º tempo: Mais de ${k}.5 gols`, prob: r1(100 - menos) }, { nome: `2º tempo: Menos de ${k}.5 gols`, prob: r1(menos) }];
  });
}

/** Médias dos últimos jogos de um time: escanteios a favor/contra e cartões dele/do adversário. */
export type EspeciaisTime = { jogos: number; escFeitos: number; escSofridos: number; cartFeitos: number; cartRival: number; chutesFeitos?: number; chutesCedidos?: number };
/** Por time no jogo: escanteios, cartões e o jeito de jogar (finalizações, bloqueadas e posse %), quando a fonte tem. */
export type EstatJogoFut = Record<string, { esc: number; cart: number; chutes?: number; bloq?: number; posse?: number }>;

/**
 * Ajuste pelo jeito de jogar: quem finaliza muito contra quem cede muitas finalizações tende a ganhar mais
 * escanteios (chutes bloqueados e cruzamentos viram escanteio). Fator = 1 + ½ × (√(chutes do time / média ×
 * chutes cedidos pelo rival / média) − 1), limitado a ±15%. Sem dados de finalização, 1.
 */
export function fatorEstilo(chutesTime: number | undefined, cedidosRival: number | undefined, media: number): number {
  if (!chutesTime || !cedidosRival || !(media > 0)) return 1;
  const f = 1 + 0.5 * (Math.sqrt((chutesTime / media) * (cedidosRival / media)) - 1);
  return Math.round(Math.min(1.15, Math.max(0.85, f)) * 1000) / 1000;
}

type BaseEsc = { escFeitos: number; escSofridos: number; chutesFeitos?: number | undefined; chutesCedidos?: number | undefined };
/** Escanteios esperados no jogo: (o que cada time cobra + o que o rival sofre)/2, cada lado ajustado pelo estilo. */
export function escanteiosEsperados(casa: BaseEsc, fora: BaseEsc): { media: number; fatorCasa: number; fatorFora: number } {
  const chutes = [casa.chutesFeitos, casa.chutesCedidos, fora.chutesFeitos, fora.chutesCedidos].filter((x): x is number => !!x);
  const media = chutes.length === 4 ? chutes.reduce((s, x) => s + x, 0) / 4 : 0;
  const fatorCasa = fatorEstilo(casa.chutesFeitos, fora.chutesCedidos, media), fatorFora = fatorEstilo(fora.chutesFeitos, casa.chutesCedidos, media);
  return { media: (casa.escFeitos + fora.escSofridos) / 2 * fatorCasa + (fora.escFeitos + casa.escSofridos) / 2 * fatorFora, fatorCasa, fatorFora };
}

/** Resume os jogos de um time (estatísticas por jogo, chave = id do time). */
export function resumirEspeciais(timeId: number, jogos: EstatJogoFut[]): EspeciaisTime {
  const validos = jogos.flatMap((j) => {
    const eu = j[String(timeId)], rival = Object.entries(j).find(([k]) => k !== String(timeId))?.[1];
    return eu && rival ? [{ eu, rival }] : [];
  });
  const n = validos.length, m = (f: (x: (typeof validos)[number]) => number) => (n ? validos.reduce((s, x) => s + f(x), 0) / n : 0);
  const comChutes = validos.filter((x) => x.eu.chutes && x.rival.chutes);
  const mc = (f: (x: (typeof validos)[number]) => number) => (comChutes.length >= 3 ? comChutes.reduce((s, x) => s + f(x), 0) / comChutes.length : undefined);
  const chutesFeitos = mc((x) => x.eu.chutes ?? 0), chutesCedidos = mc((x) => x.rival.chutes ?? 0);
  return { jogos: n, escFeitos: m((x) => x.eu.esc), escSofridos: m((x) => x.rival.esc), cartFeitos: m((x) => x.eu.cart), cartRival: m((x) => x.rival.cart),
    ...(chutesFeitos !== undefined ? { chutesFeitos } : {}), ...(chutesCedidos !== undefined ? { chutesCedidos } : {}) };
}

/**
 * Escanteios e cartões do jogo: média esperada = (o que cada time faz + o que o adversário cede)/2, somando os dois;
 * contagens com mais variação que a Poisson (desvio √(1,35 × média) escanteios, √(1,25 × média) cartões).
 */
export function mercadosEscanteiosCartoes(casa: EspeciaisTime, fora: EspeciaisTime): { nome: string; prob: number }[] {
  if (casa.jogos < MIN_JOGOS_ESPECIAIS || fora.jogos < MIN_JOGOS_ESPECIAIS) return [];
  const esc = escanteiosEsperados(casa, fora).media;
  const cart = (casa.cartFeitos + fora.cartRival) / 2 + (fora.cartFeitos + casa.cartRival) / 2;
  const out: { nome: string; prob: number }[] = [];
  const linhas = (rotulo: string, media: number, fator: number, de: number, ate: number) => {
    const sd = Math.sqrt(media * fator);
    if (!(sd > 0)) return;
    for (let l = de; l <= ate; l++) {
      const mais = (1 - normal((l + 0.5 - media) / sd)) * 100;
      out.push({ nome: `${rotulo}: Mais de ${l}.5`, prob: r1(mais) }, { nome: `${rotulo}: Menos de ${l}.5`, prob: r1(100 - mais) });
    }
  };
  linhas("Escanteios", esc, 1.35, 5, 14);
  linhas("Cartões", cart, 1.25, 1, 8);
  return out;
}

/** Acerto de um mercado especial pelo resultado (null se não for um deles ou faltar o dado). */
export function acertouEspecial(mercado: string, r: { gc1t?: number; gf1t?: number; gc2t?: number; gf2t?: number; escanteios?: number; cartoes?: number }): boolean | null {
  let m = mercado.match(/^1º tempo: (Mais|Menos) de ([\d.]+) gols$/);
  if (m) return r.gc1t === undefined || r.gf1t === undefined ? null : m[1] === "Mais" ? r.gc1t + r.gf1t > Number(m[2]) : r.gc1t + r.gf1t < Number(m[2]);
  m = mercado.match(/^2º tempo: (Mais|Menos) de ([\d.]+) gols$/);
  if (m) return r.gc2t === undefined || r.gf2t === undefined ? null : m[1] === "Mais" ? r.gc2t + r.gf2t > Number(m[2]) : r.gc2t + r.gf2t < Number(m[2]);
  m = mercado.match(/^(Escanteios|Cartões): (Mais|Menos) de ([\d.]+)$/);
  if (!m) return null;
  const v = m[1] === "Escanteios" ? r.escanteios : r.cartoes;
  return v === undefined ? null : m[2] === "Mais" ? v > Number(m[3]) : v < Number(m[3]);
}

export const ehEspecial = (mercado: string) => /^(1º tempo: |2º tempo: |Escanteios: |Cartões: )/.test(mercado);

export type Faixa = { min: number; max: number; media: number };
export type EstiloTime = { chutes: number; chutesCedidos: number; bloqueados: number | null; posse: number | null; jogos: number };
export type EscanteiosTime = { jogos: number; favor: Faixa; contra: Faixa; total: Faixa; acima: Record<string, number>; estilo: EstiloTime | null };
export const LINHAS_ESCANTEIOS = [7.5, 8.5, 9.5, 10.5, 11.5];

/** Escanteios de um time em todos os jogos dele no campeonato: mínimo, máximo e média a favor, contra e no total. */
export function resumoEscanteiosTime(timeId: number, jogos: EstatJogoFut[]): EscanteiosTime | null {
  const pares = jogos.flatMap((j) => {
    const eu = j[String(timeId)], rival = Object.entries(j).find(([k]) => k !== String(timeId))?.[1];
    return eu && rival ? [{ favor: eu.esc, contra: rival.esc, eu, rival }] : [];
  });
  if (!pares.length) return null;
  const comChutes = pares.filter((p) => p.eu.chutes && p.rival.chutes);
  const med = (xs: number[]) => r1(xs.reduce((s, x) => s + x, 0) / xs.length);
  const bloq = comChutes.filter((p) => p.eu.bloq !== undefined), posse = comChutes.filter((p) => p.eu.posse);
  const estilo: EstiloTime | null = comChutes.length >= 3 ? { jogos: comChutes.length, chutes: med(comChutes.map((p) => p.eu.chutes!)), chutesCedidos: med(comChutes.map((p) => p.rival.chutes!)),
    bloqueados: bloq.length ? med(bloq.map((p) => p.eu.bloq!)) : null, posse: posse.length ? Math.round(med(posse.map((p) => p.eu.posse!))) : null } : null;
  const faixa = (xs: number[]): Faixa => ({ min: Math.min(...xs), max: Math.max(...xs), media: r1(xs.reduce((s, x) => s + x, 0) / xs.length) });
  const totais = pares.map((p) => p.favor + p.contra);
  return { jogos: pares.length, favor: faixa(pares.map((p) => p.favor)), contra: faixa(pares.map((p) => p.contra)), total: faixa(totais),
    acima: Object.fromEntries(LINHAS_ESCANTEIOS.map((l) => [String(l), totais.filter((t) => t > l).length])), estilo };
}

/** Previsão de escanteios do jogo pelos dois resumos e chance de passar de cada linha (mesma conta do 4 do dia). */
export function previsaoEscanteios(casa: EscanteiosTime, fora: EscanteiosTime): { media: number; semEstilo: number; fatorCasa: number; fatorFora: number; linhas: { linha: number; mais: number }[] } {
  const base = (t: EscanteiosTime): BaseEsc => ({ escFeitos: t.favor.media, escSofridos: t.contra.media, chutesFeitos: t.estilo?.chutes, chutesCedidos: t.estilo?.chutesCedidos });
  const { media, fatorCasa, fatorFora } = escanteiosEsperados(base(casa), base(fora));
  const semEstilo = (casa.favor.media + fora.contra.media) / 2 + (fora.favor.media + casa.contra.media) / 2;
  const sd = Math.sqrt(media * 1.35);
  return { media: r1(media), semEstilo: r1(semEstilo), fatorCasa, fatorFora, linhas: LINHAS_ESCANTEIOS.map((l) => ({ linha: l, mais: r1((1 - normal((l - media) / sd)) * 100) })) };
}

/** Chance de passar de uma linha de escanteios pela média esperada do jogo (mesma distribuição das outras contas). */
export function chanceEscanteiosMais(media: number, linha: number): number {
  const sd = Math.sqrt(Math.max(1, media) * 1.35);
  return r1((1 - normal((linha - media) / sd)) * 100);
}

/** Resumo curto das estatísticas de escanteios dos dois times no campeonato, para mostrar junto do palpite. */
export function resumoEscanteiosTexto(casa: EscanteiosTime & { nome: string }, fora: EscanteiosTime & { nome: string }, media: number): string {
  const t = (x: EscanteiosTime & { nome: string }) => `${x.nome} cobra ${String(x.favor.media).replace(".", ",")} (mín ${x.favor.min}–máx ${x.favor.max}) e cede ${String(x.contra.media).replace(".", ",")}`;
  return `${t(casa)} · ${t(fora)} · previsão ~${String(media).replace(".", ",")} no jogo`;
}
