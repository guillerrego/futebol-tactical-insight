import type { Aposta } from "./apostas";

/** Mesmo cálculo de `resultadoAposta` (apostas.ts), aqui sem importar o zod. */
function resultadoAposta(a: Pick<Aposta, "unidades" | "unidade_centavos" | "odd" | "status">) {
  const valor = Math.round(a.unidades * a.unidade_centavos);
  const retorno = a.status === "ganhou" ? Math.round(valor * a.odd) : a.status === "anulada" ? valor : 0;
  return { valor, lucro: a.status === "pendente" ? 0 : retorno - valor };
}

/**
 * Controle de banca (pedido do usuário em 13/12/2026): o usuário informa a banca, a % por aposta e o limite de perda
 * do dia (em apostas sugeridas). O app soma o resultado das apostas registradas desde o início do controle e as de
 * hoje (horário de Brasília) e avisa quando chegar perto do limite ou passar dele.
 */
export type ConfigBanca = { bancaCentavos: number; pct: number; limiteApostas: number; inicio: string };
export const PCT_PADRAO = 2, LIMITE_PADRAO = 4;
export type StatusBanca = "ok" | "perto" | "parar";
export type ResumoBanca = {
  bancaAtual: number; lucroDesdeInicio: number; apostaSugerida: number; limiteDia: number;
  hoje: { apostas: number; lucro: number; pendente: number; perda: number; restante: number }; status: StatusBanca;
};

export const diaBR = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export function resumoBanca(c: ConfigBanca, apostas: Pick<Aposta, "criado_em" | "unidades" | "unidade_centavos" | "odd" | "status">[], agora = new Date().toISOString()): ResumoBanca {
  const desde = apostas.filter((a) => Date.parse(a.criado_em) >= Date.parse(c.inicio));
  const lucroDesdeInicio = desde.reduce((s, a) => s + resultadoAposta(a).lucro, 0);
  const bancaAtual = c.bancaCentavos + lucroDesdeInicio;
  const apostaSugerida = Math.max(0, Math.round(bancaAtual * c.pct / 100));
  const limiteDia = Math.round(c.bancaCentavos * c.pct / 100 * c.limiteApostas);
  const deHoje = desde.filter((a) => diaBR(a.criado_em) === diaBR(agora));
  const lucro = deHoje.reduce((s, a) => s + resultadoAposta(a).lucro, 0);
  const pendente = deHoje.filter((a) => a.status === "pendente").reduce((s, a) => s + resultadoAposta(a).valor, 0);
  const perda = Math.max(0, -lucro);
  const restante = Math.max(0, limiteDia - perda - pendente);
  const status: StatusBanca = perda >= limiteDia ? "parar" : perda + pendente >= limiteDia || restante < apostaSugerida ? "perto" : "ok";
  return { bancaAtual, lucroDesdeInicio, apostaSugerida, limiteDia, hoje: { apostas: deHoje.length, lucro, pendente, perda, restante }, status };
}
