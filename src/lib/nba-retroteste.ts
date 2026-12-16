// Conta que aprende com as temporadas (pedido do usuário em 16/12/2026: "pegar dos históricos da temporada e já fazer").
// Reconstrói, para cada jogo já disputado nesta temporada e na anterior, o que se sabia ANTES dele (médias até a véspera,
// fase recente, casa/fora, cansaço, confronto direto e média da liga até ali), e aprende quanto cada coisa pesa no total.
import type { PartidaRecenteNBA } from "./nba-historico";

export type JogoHist = { id: string; hora: string; temporada: number; casa: string; fora: string; pc: number; pf: number };
/** Antes do jogo: o que se sabia de cada time (só jogos anteriores da mesma temporada). */
type Antes = { n: number; atq: number; def: number; recAtq: number; recDef: number; casaAtq: number | null; casaDef: number | null; foraAtq: number | null; foraDef: number | null; ultimo: { hora: string; casa: boolean } | null };

export const NOMES_FATORES = ["constante", "fase recente", "casa e fora", "mandante cansado", "visitante cansado", "visitante em viagem", "confronto direto", "média da liga"] as const;
export type ModeloTemporadaNBA = { pesos: number[]; jogos: number; teste: { jogos: number; erroBase: number; erroModelo: number; erroRecente: number }; desvio: number; mediaLiga: number; geradoEm: string };

const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

/** Junta os jogos de todos os times (cada jogo uma vez, pelo mandante). `idPorNome` traduz o nome do adversário. */
export function montarJogos(porTime: Map<string, { temporada: number; partidas: PartidaRecenteNBA[] }[]>, idPorNome: (nome: string) => string | null): JogoHist[] {
  const jogos = new Map<string, JogoHist>();
  for (const [id, temps] of porTime) for (const t of temps) for (const p of t.partidas) {
    if (!p.casa || jogos.has(p.id)) continue;
    const fora = idPorNome(p.adversario);
    if (fora) jogos.set(p.id, { id: p.id, hora: p.hora, temporada: t.temporada, casa: id, fora, pc: p.feitos, pf: p.sofridos });
  }
  return [...jogos.values()].sort((a, b) => a.hora.localeCompare(b.hora));
}

function antesDe(lista: { hora: string; casa: boolean; f: number; s: number }[]): Antes {
  const n = lista.length;
  if (!n) return { n: 0, atq: 0, def: 0, recAtq: 0, recDef: 0, casaAtq: null, casaDef: null, foraAtq: null, foraDef: null, ultimo: null };
  const ult = lista.slice(-10).reverse();
  let p = 1, sp = 0, ra = 0, rd = 0;
  for (const x of ult) { ra += x.f * p; rd += x.s * p; sp += p; p *= 0.85; }
  const em = lista.filter((x) => x.casa), fo = lista.filter((x) => !x.casa);
  const u = lista[n - 1]!;
  return { n, atq: media(lista.map((x) => x.f)), def: media(lista.map((x) => x.s)), recAtq: ra / sp, recDef: rd / sp,
    casaAtq: em.length >= 3 ? media(em.map((x) => x.f)) : null, casaDef: em.length >= 3 ? media(em.map((x) => x.s)) : null,
    foraAtq: fo.length >= 3 ? media(fo.map((x) => x.f)) : null, foraDef: fo.length >= 3 ? media(fo.map((x) => x.s)) : null, ultimo: { hora: u.hora, casa: u.casa } };
}

/** Base (médias até a véspera) e os fatores de um jogo. */
export function fatoresJogo(c: Antes, f: Antes, hora: string, h2h: number[], mediaLiga: number): { base: number; x: number[] } {
  const base = (c.atq + f.def) / 2 + (f.atq + c.def) / 2;
  const rec = (c.recAtq + f.recDef) / 2 + (f.recAtq + c.recDef) / 2;
  const split = c.casaAtq !== null && c.casaDef !== null && f.foraAtq !== null && f.foraDef !== null ? (c.casaAtq + f.foraDef) / 2 + (f.foraAtq + c.casaDef) / 2 : base;
  const t = Date.parse(hora);
  const cansado = (a: Antes) => (a.ultimo && t - Date.parse(a.ultimo.hora) < 36 * 3600_000 ? 1 : 0);
  const viagem = cansado(f) && f.ultimo && !f.ultimo.casa ? 1 : 0;
  const h = h2h.length ? (media(h2h) - base) * h2h.length / (h2h.length + 3) : 0;
  return { base, x: [1, rec - base, split - base, cansado(c), cansado(f), viagem, h, mediaLiga - base] };
}

function resolver(a: number[][], b: number[]): number[] {
  const n = b.length, m = a.map((l, i) => [...l, b[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[piv]![c]!)) piv = r;
    [m[c], m[piv]] = [m[piv]!, m[c]!];
    const d = m[c]![c]!; if (Math.abs(d) < 1e-12) continue;
    for (let r = 0; r < n; r++) if (r !== c) { const q = m[r]![c]! / d; for (let k = c; k <= n; k++) m[r]![k]! -= q * m[c]![k]!; }
  }
  return m.map((l, i) => (Math.abs(l[i]!) < 1e-12 ? 0 : l[n]! / l[i]!));
}
function ajustar(X: number[][], y: number[]): number[] {
  const k = X[0]?.length ?? NOMES_FATORES.length;
  const vari = (j: number) => (j === 0 ? 1 : Math.max(0.05, media(X.map((x) => x[j]! ** 2))));
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((s, x) => s + x[i]! * x[j]!, 0) + (i === j ? 10 * vari(i) : 0)));
  const B = Array.from({ length: k }, (_, i) => X.reduce((s, x, n) => s + x[i]! * y[n]!, 0));
  return resolver(A, B);
}

/** Linhas de treino: um jogo por linha, com a base e os fatores do que se sabia antes; só com 8+ jogos de cada time. */
export function linhasTreino(jogos: JogoHist[]) {
  const hist = new Map<string, { hora: string; casa: boolean; f: number; s: number; adv: string; temporada: number }[]>();
  const add = (t: string, x: { hora: string; casa: boolean; f: number; s: number; adv: string; temporada: number }) => { const l = hist.get(t) ?? []; l.push(x); hist.set(t, l); };
  const liga = new Map<number, { soma: number; n: number }>();
  const out: { base: number; x: number[]; y: number; hora: string }[] = [];
  for (const g of jogos) {
    const da = (t: string) => (hist.get(t) ?? []).filter((x) => x.temporada === g.temporada);
    const c = antesDe(da(g.casa)), f = antesDe(da(g.fora));
    const lg = liga.get(g.temporada);
    if (c.n >= 8 && f.n >= 8 && lg && lg.n >= 50) {
      const h2h = da(g.casa).filter((x) => x.adv === g.fora).map((x) => x.f + x.s);
      const r = fatoresJogo(c, f, g.hora, h2h, lg.soma / lg.n);
      out.push({ ...r, y: g.pc + g.pf, hora: g.hora });
    }
    add(g.casa, { hora: g.hora, casa: true, f: g.pc, s: g.pf, adv: g.fora, temporada: g.temporada });
    add(g.fora, { hora: g.hora, casa: false, f: g.pf, s: g.pc, adv: g.casa, temporada: g.temporada });
    liga.set(g.temporada, { soma: (lg?.soma ?? 0) + g.pc + g.pf, n: (lg?.n ?? 0) + 1 });
  }
  return { linhas: out, hist, liga };
}

/** Treina com os 75% mais antigos, mede o erro nos 25% mais novos (jogos que o modelo não viu) e refaz com tudo. */
export function treinarModeloTemporada(jogos: JogoHist[]): ModeloTemporadaNBA | null {
  const { linhas, liga } = linhasTreino(jogos);
  if (linhas.length < 100) return null;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const corte = Math.floor(linhas.length * 0.75);
  const tr = linhas.slice(0, corte), te = linhas.slice(corte);
  const w1 = ajustar(tr.map((l) => l.x), tr.map((l) => l.y - l.base));
  const prev = (w: number[], l: { base: number; x: number[] }) => l.base + l.x.reduce((s, v, i) => s + v * w[i]!, 0);
  const erroModelo = media(te.map((l) => Math.abs(l.y - prev(w1, l))));
  const w = ajustar(linhas.map((l) => l.x), linhas.map((l) => l.y - l.base));
  const rmse = Math.sqrt(media(te.map((l) => (l.y - prev(w1, l)) ** 2)));
  const ultimaTemp = Math.max(...jogos.map((j) => j.temporada));
  const lg = liga.get(ultimaTemp);
  return { pesos: w.map((x) => Math.round(x * 1000) / 1000), jogos: linhas.length,
    teste: { jogos: te.length, erroBase: r1(media(te.map((l) => Math.abs(l.y - l.base)))), erroModelo: r1(erroModelo), erroRecente: r1(media(te.map((l) => Math.abs(l.y - (l.base + l.x[1]!))))) },
    desvio: r1(rmse), mediaLiga: lg ? r1(lg.soma / lg.n) : 225, geradoEm: new Date().toISOString() };
}

/** Total de um jogo que ainda vai acontecer, com o que se sabe até agora (temporada atual). */
export function preverTemporada(m: ModeloTemporadaNBA, jogos: JogoHist[], casa: string, fora: string, hora: string, temporada: number): { total: number; base: number } | null {
  const antes = jogos.filter((j) => j.temporada === temporada && Date.parse(j.hora) < Date.parse(hora));
  const lista = (t: string) => antes.filter((j) => j.casa === t || j.fora === t).map((j) => (j.casa === t ? { hora: j.hora, casa: true, f: j.pc, s: j.pf, adv: j.fora } : { hora: j.hora, casa: false, f: j.pf, s: j.pc, adv: j.casa }));
  const lc = lista(casa), lf = lista(fora);
  if (lc.length < 5 || lf.length < 5) return null;
  const mediaLiga = antes.length ? media(antes.map((j) => j.pc + j.pf)) : m.mediaLiga;
  const r = fatoresJogo(antesDe(lc), antesDe(lf), hora, lc.filter((x) => x.adv === fora).map((x) => x.f + x.s), mediaLiga);
  return { total: Math.round((r.base + r.x.reduce((s, v, i) => s + v * (m.pesos[i] ?? 0), 0)) * 10) / 10, base: Math.round(r.base * 10) / 10 };
}
