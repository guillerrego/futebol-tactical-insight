import { z } from "zod";
import type { Mercado } from "./mercados";
import type { Ultimos } from "./ultimos";

export type DadosAnalise = {
  casa: string; fora: string; hora: string; status: string;
  lc?: number; lf?: number;
  mercados: Mercado[]; principais?: Mercado[];
  ultimosCasa?: Ultimos; ultimosFora?: Ultimos;
  desfalques?: { casa: { nome: string; motivo: string }[]; fora: { nome: string; motivo: string }[] };
  contextoEstatistico?: unknown;
  dadosColetadosEm?: string;
};

export const respostaAnaliseSchema = z.object({
  resumo: z.string(), mando: z.string(), perfilCasa: z.string(), perfilFora: z.string(),
  desfalques: z.string(), riscos: z.array(z.string()),
  oportunidades: z.array(z.object({ nome: z.string(), motivo: z.string() })),
});
export type RespostaAnalise = z.infer<typeof respostaAnaliseSchema>;

export const FAIXA_ODDS_IA = { minima: 1.29, maxima: 1.80 } as const;

/** Compare unrounded probabilities so display rounding cannot admit an out-of-range odd. */
export function oddNaFaixaDaIA(prob: number) {
  return Number.isFinite(prob) && prob >= 100 / FAIXA_ODDS_IA.maxima && prob <= 100 / FAIXA_ODDS_IA.minima;
}

function mercadosQualificados(j: Pick<DadosAnalise, "mercados" | "principais">) {
  const nomes = new Map<string, Mercado>();
  // Gols individuais e totais precisam vir do cálculo que cruza desfalques.
  for (const m of j.principais ?? []) {
    if (Number.isFinite(m.prob) && m.prob >= 85 && m.prob <= 99) nomes.set(m.nome, m);
  }
  for (const m of j.mercados) {
    const golsPrincipais = /\bmarca\b|^(Mais|Menos) de .+ gols$|: (Mais|Menos) de/.test(m.nome);
    if (!golsPrincipais && Number.isFinite(m.prob) && m.prob >= 75 && m.prob <= 99 && !nomes.has(m.nome)) nomes.set(m.nome, m);
  }
  return [...nomes.values()].sort((a, b) => b.prob - a.prob);
}

export function oportunidadesElegiveis(j: Pick<DadosAnalise, "mercados" | "principais">) {
  return mercadosQualificados(j).slice(0, 5);
}

export function oportunidadesDaIA(j: Pick<DadosAnalise, "mercados" | "principais">) {
  // Apply the requested range before the limit, without changing public recommendations.
  return mercadosQualificados(j).filter((m) => oddNaFaixaDaIA(m.prob)).slice(0, 5);
}

export function perfilNoMando(u: Ultimos | undefined, mandante: boolean, hora: string) {
  // Datas do histórico não têm horário: exclui o próprio dia para evitar vazamento do resultado.
  const anteriores = (u?.jogos ?? []).filter((j) => j.data.slice(0, 10) < hora.slice(0, 10));
  const jogos = anteriores.filter((j) => j.mandante === mandante);
  const media = (campo: "gp" | "gc") => jogos.length ? Math.round(jogos.reduce((s, j) => s + j[campo], 0) / jogos.length * 100) / 100 : null;
  return { amostra: jogos.length, vitorias: jogos.filter((j) => j.r === "V").length,
    golsFeitos: media("gp"), golsSofridos: media("gc"), jogos: anteriores };
}

export function contextoDaAnalise(j: DadosAnalise) {
  return {
    partida: { casa: j.casa, fora: j.fora, inicio: j.hora, status: j.status },
    casa: perfilNoMando(j.ultimosCasa, true, j.hora),
    fora: perfilNoMando(j.ultimosFora, false, j.hora),
    taxasEsperadas: { casa: j.lc ?? null, fora: j.lf ?? null,
      definicao: "Média entre gols feitos pelo time no seu mando e gols sofridos pelo adversário no mando oposto; não é a média ofensiva geral da temporada." },
    desfalques: j.desfalques ?? null,
    estatisticasTemporada: j.contextoEstatistico ?? null,
    coletadoEm: j.dadosColetadosEm ?? null,
    criterios: { odd: { ...FAIXA_ODDS_IA, origem: "100 dividido pela probabilidade em porcentagem; não é cotação da casa" }, probabilidadeMinima: 75, probabilidadeMinimaGolsPrincipais: 85 },
    oportunidades: oportunidadesDaIA(j),
    limitacoes: ["Amostra de até 7 partidas; mando filtrado dentro dessa amostra.",
      "Perfil de gols não comprova posse, pressão, formação ou estilo tático.",
      "Lista vazia de desfalques não confirma elenco completo; não há escalação confirmada.",
      "Probabilidades estimadas; sem cotação da casa não é possível afirmar valor financeiro ou lucro."],
  };
}

export function validarOportunidades(resposta: RespostaAnalise, permitidas: Mercado[]): RespostaAnalise {
  const nomes = new Set(permitidas.filter((m) => oddNaFaixaDaIA(m.prob)).map((m) => m.nome));
  return { ...resposta, oportunidades: resposta.oportunidades.filter((m) => nomes.has(m.nome)).slice(0, 5), riscos: resposta.riscos.slice(0, 4) };
}

/** JSONB may reorder object keys; canonical ordering keeps paid-call cache keys stable. */
export function serializarContexto(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(serializarContexto).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj).filter((k) => obj[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${serializarContexto(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}