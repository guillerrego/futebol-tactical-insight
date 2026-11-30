// Regras puras para lidar com a API-Football (api-sports.io) sem esconder falhas.

/** Falha da fonte de estatísticas, com mensagem pronta para mostrar na tela. */
export class ErroFonte extends Error {
  constructor(message: string, readonly limitePorMinuto = false) {
    super(message);
    this.name = "ErroFonte";
  }
}

/**
 * A API-Football costuma responder HTTP 200 mesmo quando falha, com a lista vazia
 * e o motivo no campo `errors`. Devolve a mensagem para o usuário ou null se está tudo certo.
 */
export function mensagemErroFonte(status: number, errors: unknown): string | null {
  const lista = Array.isArray(errors) ? errors : errors && typeof errors === "object" ? Object.keys(errors) : [];
  const chaves = lista.map((k) => String(k).toLowerCase());
  if (status === 429 || chaves.includes("ratelimit")) return "Limite de consultas por minuto da API-Football atingido. Tente de novo em instantes.";
  if (chaves.includes("requests")) return "Limite diário de consultas da API-Football atingido.";
  if (chaves.includes("token") || chaves.includes("access") || status === 401 || status === 403)
    return "A API-Football recusou a chave: confira a assinatura e a chave API_FOOTBALL_KEY.";
  if (chaves.length) return "A API-Football devolveu um erro ao buscar os jogos.";
  if (status >= 400) return `A API-Football está fora do ar (HTTP ${status}).`;
  return null;
}

/** Executa em lotes pequenos para não estourar o limite de consultas por minuto. */
export async function emLotes<T, R>(itens: T[], tamanho: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < itens.length; i += tamanho) out.push(...(await Promise.all(itens.slice(i, i + tamanho).map(fn))));
  return out;
}

const AINDA_NAO_COMECOU = new Set(["NS", "TBD"]);

/** Só jogos que ainda não começaram têm previsões, odds e desfalques renovados. */
export function naoComecou(status: string | undefined, hora: string | undefined, agora: number) {
  const inicio = Date.parse(String(hora ?? ""));
  return AINDA_NAO_COMECOU.has(String(status ?? "")) && (!Number.isFinite(inicio) || inicio > agora);
}

/** Jogo sem a previsão da fonte: sem probabilidades 1X2 e sem médias de gols da temporada. */
export function dadosIncompletos(j: { percent?: { casa: number; empate: number; fora: number }; lc?: number; lf?: number }) {
  const p = j.percent;
  const semPercent = !p || p.casa + p.empate + p.fora === 0;
  return semPercent && !(j.lc ?? 0) && !(j.lf ?? 0);
}
