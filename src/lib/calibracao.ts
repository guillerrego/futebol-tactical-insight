// Calibração: o app disse X% — quantas vezes acertou de verdade? Regras puras, usadas no navegador.

export type FaixaCalibracao = { nome: string; de: number; ate: number; palpites: number; acertos: number; prevista: number; real: number | null; diferenca: number | null };

const FAIXAS: [number, number][] = [[70, 75], [75, 80], [80, 85], [85, 90], [90, 95], [95, 101]];

/**
 * Agrupa palpites já conferidos por faixa de chance prevista. Devoluções e pendentes ficam de fora.
 * `prevista` é a média do que o app disse na faixa; `real` é a taxa de acerto; `diferenca` = real − prevista.
 */
export function calibracao(lista: { prob: number; ok?: boolean; devolucao?: boolean }[]): FaixaCalibracao[] {
  const conferidos = lista.filter((p) => p.ok !== undefined && !p.devolucao);
  return FAIXAS.map(([de, ate]) => {
    const f = conferidos.filter((p) => p.prob >= de && p.prob < ate);
    const acertos = f.filter((p) => p.ok).length;
    const prevista = f.length ? Math.round(f.reduce((s, p) => s + p.prob, 0) / f.length * 10) / 10 : 0;
    const real = f.length ? Math.round(acertos / f.length * 1000) / 10 : null;
    return { nome: ate > 100 ? `${de}%+` : `${de}–${ate}%`, de, ate, palpites: f.length, acertos, prevista, real, diferenca: real === null ? null : Math.round((real - prevista) * 10) / 10 };
  }).filter((f) => f.palpites > 0);
}

/** Resumo geral: chance média prevista × acerto real, só com palpites conferidos. */
export function resumoCalibracao(lista: { prob: number; ok?: boolean; devolucao?: boolean }[]) {
  const c = lista.filter((p) => p.ok !== undefined && !p.devolucao);
  if (!c.length) return null;
  const prevista = Math.round(c.reduce((s, p) => s + p.prob, 0) / c.length * 10) / 10;
  const real = Math.round(c.filter((p) => p.ok).length / c.length * 1000) / 10;
  return { palpites: c.length, prevista, real, diferenca: Math.round((real - prevista) * 10) / 10 };
}

/** Avaliação em palavras, só com amostra mínima (30 palpites), para não tirar conclusão de sorte. */
export function leituraCalibracao(r: { palpites: number; diferenca: number }) {
  if (r.palpites < 30) return "Amostra pequena: ainda é cedo para concluir.";
  if (r.diferenca >= 3) return "O app está acertando mais do que promete.";
  if (r.diferenca <= -3) return "O app está prometendo mais do que acerta: as chances estão otimistas.";
  return "As chances do app batem com a realidade.";
}

/**
 * Resultado de apostas registradas: acerto real × chance do app e lucro esperado pelo app.
 * Lucro esperado de cada aposta = valor × (chance × odd − 1); só apostas resolvidas (sem anuladas).
 */
export function analiseApostas(apostas: { probabilidade: number; odd: number; valor: number; status: string }[]) {
  const r = apostas.filter((a) => a.status === "ganhou" || a.status === "perdeu");
  const apostado = r.reduce((s, a) => s + a.valor, 0);
  const retorno = r.reduce((s, a) => s + (a.status === "ganhou" ? a.valor * a.odd : 0), 0);
  const comChance = r.filter((a) => a.probabilidade > 0);
  const esperado = comChance.reduce((s, a) => s + a.valor * (a.probabilidade / 100 * a.odd - 1), 0);
  const ganhou = r.filter((a) => a.status === "ganhou").length;
  return {
    resolvidas: r.length, ganhou, acerto: r.length ? Math.round(ganhou / r.length * 1000) / 10 : null,
    chanceMedia: comChance.length ? Math.round(comChance.reduce((s, a) => s + a.probabilidade, 0) / comChance.length * 10) / 10 : null,
    /** Acerto mínimo para empatar com a odd média paga. */
    empate: r.length ? Math.round(r.length / r.reduce((s, a) => s + a.odd, 0) * 1000) / 10 : null,
    apostado: Math.round(apostado), lucro: Math.round(retorno - apostado),
    roi: apostado ? Math.round((retorno - apostado) / apostado * 1000) / 10 : null,
    lucroEsperado: Math.round(esperado),
  };
}

/** Tabelas de calibração por tipo de palpite, calculadas no servidor com o histórico conferido. */
export type CategoriaCalibracao = "nbaJogadores" | "nbaTotais" | "futebol";
export type TabelasCalibracao = Record<CategoriaCalibracao, FaixaCalibracao[]>;
/** Peso da amostra: com N palpites na faixa, vale N/(N+PESO) da diferença medida. */
export const PESO_CALIBRACAO = 50;
/** Correção para cima limitada: o app só ganha confiança devagar. */
export const SUBIDA_MAXIMA_CALIBRACAO = 3;

/**
 * Chance corrigida pelo que o app acertou de verdade na faixa (70%+): soma a diferença real − prometido,
 * encolhida pelo tamanho da amostra. Abaixo de 70% ou sem dados, devolve a chance original.
 */
export function chanceCorrigida(prob: number, faixas: FaixaCalibracao[] | undefined): number {
  const f = faixas?.find((x) => prob >= x.de && prob < x.ate);
  if (!f || f.diferenca === null || !f.palpites) return prob;
  const ajuste = Math.min(SUBIDA_MAXIMA_CALIBRACAO, f.diferenca * f.palpites / (f.palpites + PESO_CALIBRACAO));
  return Math.round(Math.min(99, Math.max(1, prob + ajuste)) * 10) / 10;
}

/** Qual tabela vale para uma seleção: pelo id do jogo (ESPN = NBA) e pelo nome do mercado (jogador × pontos). */
export function categoriaDaSelecao(fixtureId: number, mercado: string): CategoriaCalibracao {
  const nba = fixtureId === 2 || fixtureId >= 100_000_000;
  if (!nba) return "futebol";
  return /[·:]\s*\d+\+\s*\S/.test(mercado) ? "nbaJogadores" : "nbaTotais";
}
