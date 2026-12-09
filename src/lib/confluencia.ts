// "Palpites que se repetem" (pedido do usuário): o mesmo palpite (jogo + mercado) aparecendo em mais de um lugar do
// app é onde o app tem mais confiança. Regras puras, sem rede.

export type FonteConfluencia = "Lista EV+" | "Cotações" | "Certeiras do dia" | "Odds 1,80–2,20" | "Múltipla 3 a 5" | "Card 85%+" | "Card 75%+";
export type ItemConfluencia = { fixture: number; jogo: string; mercado: string; hora?: string; chance?: number; odd?: number; ev?: number; evento99?: number };
export type PalpiteRepetido = ItemConfluencia & { fontes: FonteConfluencia[] };

/**
 * Junta as listas de cada lugar pela chave jogo + mercado e devolve os que aparecem em `minimo` lugares ou mais
 * (2 por padrão). "Card 85%+" e "Card 75%+" contam como um lugar só (o 85% está dentro do 75%). Ordem: mais lugares
 * primeiro, depois maior chance. Odd, chance e EV vêm do primeiro lugar que tiver o dado (ordem das fontes).
 */
export function palpitesRepetidos(fontes: [FonteConfluencia, ItemConfluencia[]][], minimo = 2): PalpiteRepetido[] {
  const mapa = new Map<string, PalpiteRepetido>();
  for (const [fonte, itens] of fontes) for (const it of itens) {
    const k = `${it.fixture}|${it.mercado}`;
    const atual = mapa.get(k);
    if (!atual) { mapa.set(k, { ...it, fontes: [fonte] }); continue; }
    if (!atual.fontes.includes(fonte)) atual.fontes.push(fonte);
    for (const campo of ["hora", "chance", "odd", "ev", "evento99"] as const) if (atual[campo] === undefined && it[campo] !== undefined) (atual as Record<string, unknown>)[campo] = it[campo];
  }
  const lugares = (p: PalpiteRepetido) => new Set(p.fontes.map((f) => (f.startsWith("Card") ? "Card" : f))).size;
  return [...mapa.values()].filter((p) => lugares(p) >= minimo)
    .map((p) => ({ ...p, fontes: p.fontes.filter((f) => !(f === "Card 75%+" && p.fontes.includes("Card 85%+"))) }))
    .sort((a, b) => lugares(b) - lugares(a) || (b.chance ?? 0) - (a.chance ?? 0));
}

/** Palpite que se repetiu, guardado antes do jogo para as estatísticas. */
export type RepetidoGuardado = { fixture: number; jogo: string; mercado: string; hora: string; chance: number; odd?: number; ev?: number; fontes: string[]; lugares: number };
export const lugaresDe = (fontes: string[]) => new Set(fontes.map((f) => (f.startsWith("Card") ? "Card" : f))).size;

/** Junta o que já estava guardado no dia com o que chegou: o primeiro valor vale; antes do jogo, novos lugares somam. */
export function juntarRepetidos(antes: RepetidoGuardado[], novos: RepetidoGuardado[], agora = Date.now()): RepetidoGuardado[] {
  const mapa = new Map(antes.map((x) => [`${x.fixture}|${x.mercado}`, { ...x, fontes: [...x.fontes] }]));
  for (const n of novos) {
    const k = `${n.fixture}|${n.mercado}`, a = mapa.get(k);
    if (!a) { if (Date.parse(n.hora) > agora) mapa.set(k, { ...n, lugares: lugaresDe(n.fontes) }); continue; }
    if (!(Date.parse(a.hora) > agora)) continue;
    for (const f of n.fontes) if (!a.fontes.includes(f)) a.fontes.push(f);
    a.lugares = lugaresDe(a.fontes);
  }
  return [...mapa.values()];
}

type Conferido = { chance: number; odd?: number; lugares: number; fontes: string[]; resultado: "ganhou" | "perdeu" | "anulada" | null };
export type LinhaResumoRepetidos = { nome: string; resolvidos: number; acertos: number; acerto: number | null; chanceMedia: number | null; comOdd: number; lucro: number; roi: number | null };

/** Estatísticas: geral, por quantidade de lugares (2, 3, 4+) e por lugar onde apareceu; lucro só com odd da 99play. */
export function resumoRepetidos(itens: Conferido[]): { geral: LinhaResumoRepetidos; porLugares: LinhaResumoRepetidos[]; porFonte: LinhaResumoRepetidos[]; pendentes: number } {
  const linha = (nome: string, xs: Conferido[]): LinhaResumoRepetidos => {
    const r = xs.filter((x) => x.resultado === "ganhou" || x.resultado === "perdeu");
    const acertos = r.filter((x) => x.resultado === "ganhou").length;
    const comOdd = r.filter((x) => x.odd && x.odd > 1);
    const lucro = Math.round(comOdd.reduce((s, x) => s + (x.resultado === "ganhou" ? x.odd! - 1 : -1), 0) * 100) / 100;
    return { nome, resolvidos: r.length, acertos, acerto: r.length ? Math.round(acertos / r.length * 1000) / 10 : null,
      chanceMedia: r.length ? Math.round(r.reduce((s, x) => s + x.chance, 0) / r.length * 10) / 10 : null,
      comOdd: comOdd.length, lucro, roi: comOdd.length ? Math.round(lucro / comOdd.length * 1000) / 10 : null };
  };
  const fontes = [...new Set(itens.flatMap((x) => x.fontes))].sort();
  return {
    geral: linha("Todos", itens),
    porLugares: [["2 lugares", (n: number) => n === 2], ["3 lugares", (n: number) => n === 3], ["4 ou mais", (n: number) => n >= 4]].map(([nome, f]) => linha(nome as string, itens.filter((x) => (f as (n: number) => boolean)(x.lugares)))).filter((l) => l.resolvidos > 0),
    porFonte: fontes.map((f) => linha(f, itens.filter((x) => x.fontes.includes(f)))).filter((l) => l.resolvidos > 0),
    pendentes: itens.filter((x) => x.resultado === null).length,
  };
}
