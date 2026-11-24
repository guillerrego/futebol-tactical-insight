import { acertou } from "./acertos";

/** Não confere resultados antes de duas horas do início, mesmo com placar salvo. */
export function podeConferirResultado(hora: string | null | undefined, agora: number): boolean {
  if (!hora) return false;
  const inicio = Date.parse(hora);
  return Number.isFinite(inicio) && agora >= inicio + 2 * 60 * 60 * 1000;
}

/** Decide ganhou/perdeu pelo placar final; null = mercado não reconhecido (fica pendente). */
export function liquidarMercado(mercado: string, casa: string, fora: string, gc: number, gf: number): "ganhou" | "perdeu" | null {
  const r = (ok: boolean | null) => (ok === null ? null : ok ? "ganhou" : "perdeu");
  if (mercado === "Ambos marcam: sim") return r(gc > 0 && gf > 0);
  if (mercado === "Ambos marcam: não") return r(!(gc > 0 && gf > 0));
  if (mercado === `Vitória ${casa}`) return r(gc > gf);
  if (mercado === `Vitória ${fora}`) return r(gf > gc);
  if (mercado === `${casa} ou empate`) return r(gc >= gf);
  if (mercado === `${fora} ou empate`) return r(gf >= gc);
  if (mercado === `${casa} ou ${fora} (sem empate)`) return r(gc !== gf);
  const t = mercado.match(/^(.+): (Mais|Menos) de ([\d.]+) gols$/);
  if (t) {
    const g = t[1] === casa ? gc : t[1] === fora ? gf : null;
    if (g === null) return null;
    return r(t[2] === "Mais" ? g > Number(t[3]) : g < Number(t[3]));
  }
  return r(acertou(mercado, casa, fora, gc, gf));
}

type Placar = { casa: string; fora: string; gols_casa: number; gols_fora: number };
/** Múltipla: perde se uma perna perde; ganha só quando todas ganham. */
export function liquidarMultipla(pernas: { fixture_id: number; mercado: string }[], placares: Map<number, Placar>): "ganhou" | "perdeu" | null {
  let todas = true;
  for (const p of pernas) {
    const f = placares.get(Number(p.fixture_id));
    const r = f ? liquidarMercado(p.mercado, f.casa, f.fora, f.gols_casa, f.gols_fora) : null;
    if (r === "perdeu") return "perdeu";
    if (r !== "ganhou") todas = false;
  }
  return todas ? "ganhou" : null;
}
