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
