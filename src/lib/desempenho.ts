// Painel "O que está dando lucro" (pedido do usuário): cada seção do app numa linha, com acerto real × prometido,
// lucro e ROI apostando 1 unidade em cada palpite. Regras puras, sem rede.

export type ItemDesempenho = { prob: number; ok: boolean | null; odd?: number | null; /** Dia (AAAA-MM-DD, Brasília) do palpite. */ data?: string | undefined };
/** Início da versão nova (16/12/2026: conta que aprende na NBA e no 1x2 do futebol, Múltipla da esperança, etc.). */
export const VERSAO_NOVA = "2026-12-16";
export type Veredito = "lucro" | "prejuizo" | "pouca-amostra" | "sem-odd" | "sem-historico";
export type LinhaDesempenho = {
  secao: string; esporte: "futebol" | "nba" | "ambos"; resolvidos: number; acertos: number; acerto: number | null; chanceMedia: number | null;
  comOdd: number; lucro: number; roi: number | null; oddEstimada: boolean; veredito: Veredito; nota?: string;
  /** Os mesmos números só com os palpites desde a versão nova (`VERSAO_NOVA`). */
  nova?: Omit<LinhaDesempenho, "secao" | "esporte" | "nova" | "nota">;
};

/** Amostra mínima para dar veredito. */
export const AMOSTRA_MINIMA_DESEMPENHO = 30;

/** Resume uma seção: só palpites conferidos (ok verdadeiro/falso); lucro só dos que têm odd. */
export function linhaDesempenho(secao: string, esporte: "futebol" | "nba" | "ambos", itens: ItemDesempenho[], oddEstimada = false): LinhaDesempenho {
  const { secao: _s, esporte: _e, ...nova } = calcular(secao, esporte, itens.filter((x) => !!x.data && x.data >= VERSAO_NOVA), oddEstimada);
  return { ...calcular(secao, esporte, itens, oddEstimada), nova };
}
function calcular(secao: string, esporte: "futebol" | "nba" | "ambos", itens: ItemDesempenho[], oddEstimada: boolean): LinhaDesempenho {
  const r = itens.filter((x) => x.ok === true || x.ok === false);
  const acertos = r.filter((x) => x.ok).length;
  const comOdd = r.filter((x) => x.odd && x.odd > 1);
  const lucro = Math.round(comOdd.reduce((s, x) => s + (x.ok ? x.odd! - 1 : -1), 0) * 100) / 100;
  const roi = comOdd.length ? Math.round(lucro / comOdd.length * 1000) / 10 : null;
  const veredito: Veredito = r.length < AMOSTRA_MINIMA_DESEMPENHO ? "pouca-amostra" : roi === null ? "sem-odd" : roi >= 0 ? "lucro" : "prejuizo";
  return { secao, esporte, resolvidos: r.length, acertos, acerto: r.length ? Math.round(acertos / r.length * 1000) / 10 : null,
    chanceMedia: r.length ? Math.round(r.reduce((s, x) => s + x.prob, 0) / r.length * 10) / 10 : null, comOdd: comOdd.length, lucro, roi, oddEstimada, veredito };
}

export const semHistorico = (secao: string, esporte: "futebol" | "nba" | "ambos", nota: string): LinhaDesempenho =>
  ({ secao, esporte, resolvidos: 0, acertos: 0, acerto: null, chanceMedia: null, comOdd: 0, lucro: 0, roi: null, oddEstimada: false, veredito: "sem-historico", nota });

/** Ordem do painel: primeiro o que dá lucro (maior ROI), depois pouca amostra, depois o que perde, por último sem histórico. */
export function ordenarDesempenho(linhas: LinhaDesempenho[]): LinhaDesempenho[] {
  const peso: Record<Veredito, number> = { lucro: 0, "sem-odd": 1, "pouca-amostra": 2, prejuizo: 3, "sem-historico": 4 };
  return [...linhas].sort((a, b) => peso[a.veredito] - peso[b.veredito] || (b.roi ?? -999) - (a.roi ?? -999) || b.resolvidos - a.resolvidos);
}
