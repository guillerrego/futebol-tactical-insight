import { z } from "zod";
import { oportunidadesDaIA, respostaAnaliseSchema, type DadosAnalise } from "./analise-futebol";

export const analiseSalvaSchema = z.object({
  analise: respostaAnaliseSchema,
  mercados: z.array(z.object({ nome: z.string(), prob: z.number() })),
  geradaEm: z.string(),
  recebidaEm: z.number(),
  jogo: z.object({ id: z.number(), casa: z.string(), fora: z.string(), hora: z.string(), status: z.string(), mercados: z.array(z.object({ nome: z.string(), prob: z.number() })), principais: z.array(z.object({ nome: z.string(), prob: z.number() })).optional() }).optional(),
});
export type AnaliseSalva = z.infer<typeof analiseSalvaSchema>;
export type JogoInicio = DadosAnalise & { id: number };
export const PRAZO_ANALISE_LOCAL_MS = 60 * 60 * 1000;
export function jogoAntesDoInicio(jogo: JogoInicio, agora: number) {
  return jogo.status === "NS" && Date.parse(jogo.hora) > agora;
}
export function oportunidadesNoInicio(jogos: JogoInicio[], analises: Record<number, AnaliseSalva>, agora: number) {
  const partidas = new Map<number, JogoInicio>();
  for (const resposta of Object.values(analises)) {
    if (resposta.jogo) {
      const { principais, ...jogo } = resposta.jogo;
      partidas.set(jogo.id, { ...jogo, ...(principais ? { principais } : {}) });
    }
  }
  for (const jogo of jogos) partidas.set(jogo.id, jogo);
  return [...partidas.values()].flatMap((jogo) => {
    const resposta = analises[jogo.id];
    if (!jogoAntesDoInicio(jogo, agora) || !resposta || agora - resposta.recebidaEm >= PRAZO_ANALISE_LOCAL_MS || resposta.recebidaEm > agora) return [];
    const permitidas = oportunidadesDaIA(jogo);
    return resposta.analise.oportunidades.flatMap((o) => {
      const mercado = resposta.mercados.find((m) => m.nome === o.nome && permitidas.some((p) => p.nome === m.nome && p.prob === m.prob));
      return mercado ? [{ jogo, mercado, motivo: o.motivo, geradaEm: resposta.geradaEm }] : [];
    });
  }).sort((a, b) => b.mercado.prob - a.mercado.prob || Date.parse(a.jogo.hora) - Date.parse(b.jogo.hora)).slice(0, 5);
}