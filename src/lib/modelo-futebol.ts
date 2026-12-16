// Conta que aprende do futebol (pedido do usuário em 16/12/2026, como a da NBA): a partir dos resultados guardados,
// reconstrói o que se sabia de cada time ANTES de cada jogo e aprende os gols esperados de cada lado (regressão de
// Poisson com "ridge"); o 1x2 sai da matriz de placares (Dixon-Coles). No teste com jogos que não viu, acertou o
// resultado bem melhor que o percentual da API-Football (que superestima o empate); nos gols, a conta atual segue melhor.
import { matrizPlacares } from "./mercados";

export type JogoFut = { fx: number; data: string; liga: string; c: number; f: number; gc: number; gf: number };
type Reg = { data: string; casa: boolean; gp: number; gs: number; liga: string };
type Linha = { fx: number; data: string; gc: number; gf: number; lh: number; la: number; xc: number[]; xf: number[] };
export type ModeloFutebol = { pesosC: number[]; pesosF: number[]; jogos: number;
  teste: { jogos: number; brierModelo: number; brierLiga: number; loglossModelo: number; loglossLiga: number }; geradoEm: string };

const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const MIN_JOGOS = 4;

function estado(lst: Reg[]) {
  const n = lst.length;
  const ult = lst.slice(-6).reverse();
  let p = 1, sp = 0, rp = 0, rs = 0;
  for (const x of ult) { rp += x.gp * p; rs += x.gs * p; sp += p; p *= 0.85; }
  const em = lst.filter((x) => x.casa), fo = lst.filter((x) => !x.casa);
  return { n, gp: media(lst.map((x) => x.gp)), gs: media(lst.map((x) => x.gs)), rp: rp / sp, rs: rs / sp,
    casaGp: em.length >= 3 ? media(em.map((x) => x.gp)) : null, casaGs: em.length >= 3 ? media(em.map((x) => x.gs)) : null,
    foraGp: fo.length >= 3 ? media(fo.map((x) => x.gp)) : null, foraGs: fo.length >= 3 ? media(fo.map((x) => x.gs)) : null };
}

/** Fatores de um jogo (log dos gols esperados pela força, ajustes de fase recente e casa/fora, média da liga). */
function fatores(sc: ReturnType<typeof estado>, sf: ReturnType<typeof estado>, lh: number, la: number) {
  const lt = (lh + la) / 2, k = (n: number) => n / (n + 5);
  const attc = 1 + k(sc.n) * (sc.gp / lt - 1), defc = 1 + k(sc.n) * (sc.gs / lt - 1);
  const attf = 1 + k(sf.n) * (sf.gp / lt - 1), deff = 1 + k(sf.n) * (sf.gs / lt - 1);
  const bc = Math.max(0.05, lh * attc * deff), bf = Math.max(0.05, la * attf * defc);
  const recc = Math.max(0.05, lh * (sc.rp / lt) * (sf.rs / lt)), recf = Math.max(0.05, la * (sf.rp / lt) * (sc.rs / lt));
  const spc = Math.max(0.05, lh * (sc.casaGp !== null ? sc.casaGp / lh : attc) * (sf.foraGs !== null ? sf.foraGs / lh : deff));
  const spf = Math.max(0.05, la * (sf.foraGp !== null ? sf.foraGp / la : attf) * (sc.casaGs !== null ? sc.casaGs / la : defc));
  return { xc: [1, Math.log(bc), Math.log(recc) - Math.log(bc), Math.log(spc) - Math.log(bc), Math.log(lh)], xf: [1, Math.log(bf), Math.log(recf) - Math.log(bf), Math.log(spf) - Math.log(bf), Math.log(la)] };
}

/** Percorre os jogos em ordem e monta as linhas de treino (só com 4+ jogos de cada time antes). */
export function linhasFutebol(jogos: JogoFut[]) {
  const ord = [...jogos].sort((a, b) => a.data.localeCompare(b.data) || a.fx - b.fx);
  const hist = new Map<number, Reg[]>();
  const liga = new Map<string, { n: number; h: number; a: number }>(), glob = { n: 0, h: 0, a: 0 };
  const out: Linha[] = [];
  const medias = (lg: string) => { const L = liga.get(lg); return L && L.n >= 20 ? [L.h / L.n, L.a / L.n] : glob.n ? [glob.h / glob.n, glob.a / glob.n] : [1.5, 1.2]; };
  for (const g of ord) {
    const hc = (hist.get(g.c) ?? []).filter((x) => x.data < g.data), hf = (hist.get(g.f) ?? []).filter((x) => x.data < g.data);
    const [lh, la] = medias(g.liga) as [number, number];
    if (hc.length >= MIN_JOGOS && hf.length >= MIN_JOGOS) out.push({ fx: g.fx, data: g.data, gc: g.gc, gf: g.gf, lh, la, ...fatores(estado(hc), estado(hf), lh, la) });
    hist.set(g.c, [...(hist.get(g.c) ?? []), { data: g.data, casa: true, gp: g.gc, gs: g.gf, liga: g.liga }]);
    hist.set(g.f, [...(hist.get(g.f) ?? []), { data: g.data, casa: false, gp: g.gf, gs: g.gc, liga: g.liga }]);
    const L = liga.get(g.liga) ?? { n: 0, h: 0, a: 0 };
    liga.set(g.liga, { n: L.n + 1, h: L.h + g.gc, a: L.a + g.gf }); glob.n++; glob.h += g.gc; glob.a += g.gf;
  }
  return { linhas: out, hist, medias };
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
/** Regressão de Poisson (IRLS) puxada para "gols = força × liga" (peso 1 no log da base), com λ = 5. */
function poissonRidge(X: number[][], y: number[]): number[] {
  const k = X[0]!.length, prior = [0, 1, 0, 0, 0];
  let w = [...prior];
  for (let it = 0; it < 30; it++) {
    const eta = X.map((x) => x.reduce((s, v, i) => s + v * w[i]!, 0));
    const mu = eta.map((e) => Math.exp(Math.min(3, e)));
    const z = eta.map((e, n) => e + (y[n]! - mu[n]!) / mu[n]!);
    const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((s, x, n) => s + x[i]! * x[j]! * mu[n]!, 0) + (i === j ? 5 : 0)));
    const B = Array.from({ length: k }, (_, i) => X.reduce((s, x, n) => s + x[i]! * mu[n]! * z[n]!, 0) + 5 * prior[i]!);
    w = resolver(A, B);
  }
  return w;
}
const lambda = (w: number[], x: number[]) => Math.exp(Math.min(3, x.reduce((s, v, i) => s + v * w[i]!, 0)));

/** 1x2 pela matriz de placares (0–1). */
export function resultadoPorGols(lc: number, lf: number) {
  const m = matrizPlacares(lc, lf);
  let c = 0, e = 0, f = 0;
  m.forEach((l, i) => l.forEach((p, j) => { if (i > j) c += p; else if (i === j) e += p; else f += p; }));
  return { casa: c, empate: e, fora: f };
}

function avaliar(ls: Linha[], prev: (l: Linha) => [number, number]) {
  let brier = 0, ll = 0;
  for (const l of ls) {
    const [lc, lf] = prev(l); const r = resultadoPorGols(lc, lf);
    const res = l.gc > l.gf ? [1, 0, 0] : l.gc === l.gf ? [0, 1, 0] : [0, 0, 1];
    const p = [r.casa, r.empate, r.fora];
    brier += p.reduce((s, x, i) => s + (x - res[i]!) ** 2, 0);
    ll += -Math.log(Math.max(1e-6, p[res.indexOf(1)]!));
  }
  const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
  return { brier: r4(brier / ls.length), logloss: r4(ll / ls.length) };
}

/** Treina com os 75% mais antigos, testa nos 25% mais novos e refaz com tudo. */
export function treinarModeloFutebol(jogos: JogoFut[]): ModeloFutebol | null {
  const { linhas } = linhasFutebol(jogos);
  if (linhas.length < 300) return null;
  const corte = Math.floor(linhas.length * 0.75), tr = linhas.slice(0, corte), te = linhas.slice(corte);
  const wc = poissonRidge(tr.map((l) => l.xc), tr.map((l) => l.gc)), wf = poissonRidge(tr.map((l) => l.xf), tr.map((l) => l.gf));
  const m = avaliar(te, (l) => [lambda(wc, l.xc), lambda(wf, l.xf)]), lg = avaliar(te, (l) => [l.lh, l.la]);
  const r3 = (v: number[]) => v.map((x) => Math.round(x * 1000) / 1000);
  return { pesosC: r3(poissonRidge(linhas.map((l) => l.xc), linhas.map((l) => l.gc))), pesosF: r3(poissonRidge(linhas.map((l) => l.xf), linhas.map((l) => l.gf))), jogos: linhas.length,
    teste: { jogos: te.length, brierModelo: m.brier, brierLiga: lg.brier, loglossModelo: m.logloss, loglossLiga: lg.logloss }, geradoEm: new Date().toISOString() };
}

/** Gols esperados e 1x2 de um jogo que ainda vai acontecer (null sem 4+ jogos de cada time na base). */
export function preverFutebol(m: ModeloFutebol, jogos: JogoFut[], casa: number, fora: number, liga: string, data: string) {
  const { hist, medias } = linhasFutebol(jogos.filter((j) => j.data < data));
  const hc = hist.get(casa) ?? [], hf = hist.get(fora) ?? [];
  if (hc.length < MIN_JOGOS || hf.length < MIN_JOGOS) return null;
  // Times de divisões diferentes (copa: time da 4ª divisão × time da 1ª) não são comparáveis pelos gols de cada
  // um na própria liga: só prevê quando os dois têm 3+ jogos numa mesma liga.
  const conta = (h: Reg[]) => h.reduce((m, x) => m.set(x.liga, (m.get(x.liga) ?? 0) + 1), new Map<string, number>());
  const lc0 = conta(hc), lf0 = conta(hf);
  if (![...lc0].some(([l, n]) => n >= 3 && (lf0.get(l) ?? 0) >= 3)) return null;
  const [lh, la] = medias(liga) as [number, number];
  const x = fatores(estado(hc), estado(hf), lh, la);
  const lc = lambda(m.pesosC, x.xc), lf = lambda(m.pesosF, x.xf);
  return { lc: Math.round(lc * 100) / 100, lf: Math.round(lf * 100) / 100, ...resultadoPorGols(lc, lf), jogosCasa: hc.length, jogosFora: hf.length };
}

/**
 * 1x2 da conta que aprende × da fonte (API-Football) nos jogos que já terminaram (16/12/2026). Erro (Brier: soma dos
 * quadrados da diferença entre a chance dada e o que aconteceu; menor é melhor) e quantas vezes o mais provável de
 * cada um aconteceu. A fonte só entra nos jogos em que ela deu previsão (há copas em que vem 0/0/0).
 */
export type JogoComparado = { jogo: string; data: string; placar: string; modelo: { casa: number; empate: number; fora: number }; fonte: { casa: number; empate: number; fora: number } };
export function compararResultados(jogos: JogoComparado[]) {
  const res = (p: string) => { const [a, b] = p.split(" × ").map(Number); return a! > b! ? 0 : a === b ? 1 : 2; };
  const norm = (x: { casa: number; empate: number; fora: number }) => { const s = x.casa + x.empate + x.fora; return s > 0 ? [x.casa / s, x.empate / s, x.fora / s] : null; };
  const brier = (p: number[], r: number) => p.reduce((s, v, i) => s + (v - (i === r ? 1 : 0)) ** 2, 0);
  const maior = (p: number[]) => p.indexOf(Math.max(...p));
  const r3 = (n: number) => Math.round(n * 1000) / 1000, r1 = (n: number) => Math.round(n * 10) / 10;
  const todos = jogos.filter((j) => /^\d+ × \d+$/.test(j.placar) && norm(j.modelo));
  const comFonte = todos.filter((j) => norm(j.fonte));
  const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
  const m = (lista: JogoComparado[], qual: "modelo" | "fonte") => {
    const xs = lista.map((j) => ({ p: norm(j[qual])!, r: res(j.placar) }));
    return { brier: xs.length ? r3(media(xs.map((x) => brier(x.p, x.r)))!) : null, acertoFavorito: xs.length ? r1(xs.filter((x) => maior(x.p) === x.r).length / xs.length * 100) : null,
      empatePrevisto: xs.length ? r1(media(xs.map((x) => x.p[1]! * 100))!) : null };
  };
  return { jogos: todos.length, empateReal: todos.length ? r1(todos.filter((j) => res(j.placar) === 1).length / todos.length * 100) : null,
    modelo: m(todos, "modelo"), comFonte: comFonte.length, modeloNosComFonte: m(comFonte, "modelo"), fonte: m(comFonte, "fonte") };
}
