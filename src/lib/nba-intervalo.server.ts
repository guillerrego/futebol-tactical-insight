import { marcarPronto, usavel } from "./memo";
import { lerAoVivoNBA, type JogoAoVivoNBA } from "./nba-intervalo";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
// Só o resumo compacto fica em memória (o JSON da ESPN é grande), por 4 segundos.
const cache = new Map<string, { expira: number; valor: Promise<JogoAoVivoNBA | null> }>();

export function jogoAoVivoNBA(eventoId: string): Promise<JogoAoVivoNBA | null> {
  const c = cache.get(eventoId);
  if (c && c.expira > Date.now() && usavel(c.valor)) return c.valor;
  const valor = fetch(`${ESPN}/summary?event=${eventoId}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CraqueIA/1.0)", Accept: "application/json" }, signal: AbortSignal.timeout(15_000) })
    .then(async (r) => (r.ok ? lerAoVivoNBA(await r.json()) : null)).catch(() => null);
  if (cache.size >= 100) { const k = cache.keys().next().value; if (k !== undefined) cache.delete(k); }
  cache.set(eventoId, { expira: Date.now() + 4_000, valor }); marcarPronto(valor);
  void valor.then((v) => { if (!v) cache.delete(eventoId); });
  return valor;
}
