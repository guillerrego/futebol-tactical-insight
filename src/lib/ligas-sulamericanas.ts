// Primeira divisão de Bolívia, Chile, Equador, Paraguai e Uruguai (pedido do usuário), reconhecidas pelo país e
// pelo nome da liga que a API-Football manda em cada jogo, em vez de ids fixos: Paraguai e Uruguai dividem a
// temporada em torneios (Apertura, Intermedio, Clausura) com ids diferentes. Regras puras, sem rede.

type LigaFx = { id: number; name?: string | null; country?: string | null };

const NAO = /women|femen|reserv|sub-?\d|u\d{2}|primera b\b|segunda|serie b\b|intermedia\b|ascenso|copa|cup|super|play-?off/i;

const PRIMEIRA: Record<string, RegExp> = {
  Bolivia: /primera divisi[oó]n|divisi[oó]n profesional|liga profesional/i,
  Chile: /primera divisi[oó]n|liga de primera/i,
  Ecuador: /liga ?pro|serie a\b/i,
  Paraguay: /divisi[oó]n profesional|primera divisi[oó]n|divisi[oó]n de honor/i,
  Uruguay: /primera divisi[oó]n/i,
};

/** Primeira divisão de um dos 5 países (qualquer torneio da temporada: Apertura, Intermedio, Clausura). */
export function primeiraSulAmericana(l: LigaFx): boolean {
  const re = l.country ? PRIMEIRA[l.country] : undefined;
  const nome = l.name ?? "";
  return !!re && re.test(nome) && !NAO.test(nome);
}

/** Liga coberta pelo app: lista fixa de ids ou primeira divisão de Bolívia, Chile, Equador, Paraguai ou Uruguai. */
export function ligaCoberta(ids: readonly number[], l: LigaFx): boolean {
  return ids.includes(l.id) || primeiraSulAmericana(l);
}

export const PAIS_PT: Record<string, string> = { Bolivia: "Bolívia", Chile: "Chile", Ecuador: "Equador", Paraguay: "Paraguai", Uruguay: "Uruguai" };
