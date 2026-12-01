// Separa as apostas por esporte sem mudar o banco: o id do jogo já diz de onde ele veio.
// API-Football (futebol) usa ids de até alguns milhões; a ESPN (NBA) usa ids acima de 100 milhões.
// Seleções lançadas à mão usam 1 (futebol) ou 2 (NBA).

export type Esporte = "futebol" | "nba";
export const ID_MANUAL: Record<Esporte, number> = { futebol: 1, nba: 2 };
const LIMITE_ESPN = 100_000_000;

export function esporteDoJogo(fixtureId: number): Esporte {
  return fixtureId === ID_MANUAL.nba || fixtureId >= LIMITE_ESPN ? "nba" : "futebol";
}

/** Esporte de uma aposta; múltipla com pernas dos dois esportes é "mista". */
export function esporteDaAposta(a: { fixture_id: number; pernas?: unknown }): Esporte | "mista" {
  const pernas = Array.isArray(a.pernas) ? (a.pernas as { fixture_id?: unknown }[]) : null;
  if (!pernas?.length) return esporteDoJogo(Number(a.fixture_id));
  const tipos = new Set(pernas.map((p) => esporteDoJogo(Number(p.fixture_id))));
  return tipos.size > 1 ? "mista" : [...tipos][0] ?? "futebol";
}

/** Na aba de um esporte aparecem as apostas dele e as mistas (que têm as duas coisas). */
export function apostaNoEsporte(a: { fixture_id: number; pernas?: unknown }, filtro: Esporte | "todas") {
  if (filtro === "todas") return true;
  const e = esporteDaAposta(a);
  return e === filtro || e === "mista";
}
