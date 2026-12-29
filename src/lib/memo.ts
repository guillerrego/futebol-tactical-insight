/**
 * Cloudflare Workers não deixa um pedido esperar uma promessa criada por outro pedido que ainda não terminou
 * ("This promise was created by a request that has since ended, so it can never settle"). Os caches em memória
 * guardavam a promessa em andamento; agora só reaproveitam a promessa depois de resolvida (29/12/2026).
 */
const prontas = new WeakSet<Promise<unknown>>();
export function marcarPronto<T>(p: Promise<T>): Promise<T> { p.then(() => { prontas.add(p); }, () => {}); return p; }
export function usavel(p: Promise<unknown> | null | undefined): boolean { return !!p && prontas.has(p); }
