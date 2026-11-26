import { palpitesDoPeriodo } from "./acertos";
import { liquidarMercado, podeConferirResultado } from "./liquidacao";
import type { AnaliseSalva } from "./oportunidades-inicio";

export type PlacarIA = { fixture_id: number; gols_casa: number; gols_fora: number; liga: string };

/** Only recommendations actually present in the delivered pre-match snapshot count. */
export function palpitesEnviadosIA(analises: Record<number, AnaliseSalva>) {
  return palpitesDoPeriodo(Object.values(analises).flatMap((a) => {
    const j = a.jogo;
    if (!j || j.status !== "NS" || !Number.isFinite(a.recebidaEm) || a.recebidaEm >= Date.parse(j.hora) || !(Date.parse(a.geradaEm) < Date.parse(j.hora))) return [];
    const nomes = new Set(a.analise.oportunidades.map((o) => o.nome));
    const vistos = new Set<string>();
    const palpites = a.mercados.filter((m) => nomes.has(m.nome) && !vistos.has(m.nome) && (vistos.add(m.nome), true));
    return palpites.length ? [{ ...j, data: j.hora.slice(0, 10), palpites }] : [];
  }));
}

function conferir(nome: string, casa: string, fora: string, gc: number, gf: number) {
  const handicap = nome.match(/^Handicap (.+) ([+-][\d.]+)$/);
  if (handicap) {
    const time = handicap[1];
    const linha = Number(handicap[2]);
    if (time !== casa && time !== fora) return null;
    const saldo = (time === casa ? gc - gf : gf - gc) + linha;
    return saldo === 0 ? null : saldo > 0;
  }
  const resultado = liquidarMercado(nome, casa, fora, gc, gf);
  return resultado === null ? null : resultado === "ganhou";
}

export function resumoAcertosIA(analises: Record<number, AnaliseSalva>, placares: PlacarIA[], agora: number) {
  const resultados = new Map(placares.map((p) => [p.fixture_id, p]));
  const mercados = new Map<string, { nome: string; total: number; acertos: number }>();
  let total = 0, acertos = 0, pendentes = 0;
  const detalhes = palpitesEnviadosIA(analises).flatMap((j) => {
    const placar = podeConferirResultado(j.hora, agora) ? resultados.get(j.id) : undefined;
    if (!placar) { pendentes += j.palpites.length; return []; }
    const itens = j.palpites.flatMap((p) => {
      const ok = conferir(p.nome, j.casa, j.fora, placar.gols_casa, placar.gols_fora);
      if (ok === null) { pendentes++; return []; }
      total++; if (ok) acertos++;
      const nome = p.nome.replace(j.casa, "Mandante").replace(j.fora, "Visitante");
      const m = mercados.get(nome) ?? { nome, total: 0, acertos: 0 };
      m.total++; if (ok) m.acertos++;
      mercados.set(nome, m);
      return [{ ...p, ok }];
    });
    return itens.length ? [{ data: j.data, liga: placar.liga, casa: j.casa, fora: j.fora, placar: `${placar.gols_casa} × ${placar.gols_fora}`, itens }] : [];
  }).sort((a, b) => b.data.localeCompare(a.data));
  const pct = (a: number, t: number) => t ? Math.round(a / t * 100) : 0;
  return { total, acertos, taxa: pct(acertos, total), pendentes, mercados: [...mercados.values()].map((m) => ({ ...m, taxa: pct(m.acertos, m.total) })), detalhes };
}