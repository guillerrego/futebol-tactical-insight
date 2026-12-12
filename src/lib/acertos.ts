/** Data dos jogos que inaugura o novo acompanhamento de palpites. */
export const INICIO_ESTATISTICAS_PALPITES = "2026-11-26";
export function palpitesDoPeriodo<T extends { data: string }>(jogos: T[]): T[] {
  return jogos.filter((j) => j.data >= INICIO_ESTATISTICAS_PALPITES);
}

/** Confere se um palpite acertou dado o placar final. null = mercado desconhecido. */
export function acertou(nome: string, casa: string, fora: string, gc: number, gf: number): boolean | null {
  const total = gc + gf;
  let m = nome.match(/^(Mais|Menos) de ([\d.]+) gols$/);
  if (m) return m[1] === "Mais" ? total > Number(m[2]) : total < Number(m[2]);
  const gols = (t: string) => (t === casa ? gc : t === fora ? gf : null);
  // Gols de um time: "Time: Mais de 1.5 gols".
  m = nome.match(/^(.+): (Mais|Menos) de ([\d.]+) gols$/);
  if (m) { const g = gols(m[1]!); return g === null ? null : m[2] === "Mais" ? g > Number(m[3]) : g < Number(m[3]); }
  if (nome === "Gols: ímpar") return total % 2 === 1;
  if (nome === "Gols: par") return total % 2 === 0;
  m = nome.match(/^(.+) vence sem sofrer gol$/);
  if (m) return m[1] === casa ? gc > gf && gf === 0 : m[1] === fora ? gf > gc && gc === 0 : null;
  // Combinações com o resultado: "Vitória Time e ambos marcam", "Empate e Mais de 2.5 gols".
  m = nome.match(/^(Vitória .+|Empate) e (ambos marcam|(?:Mais|Menos) de [\d.]+ gols)$/);
  if (m) {
    const r = acertou(m[1]!, casa, fora, gc, gf), g = m[2] === "ambos marcam" ? gc > 0 && gf > 0 : acertou(m[2]!, casa, fora, gc, gf);
    return r === null || g === null ? null : r && g;
  }
  if (nome === "Empate") return gc === gf;
  if (nome === "Ambos marcam: sim") return gc > 0 && gf > 0;
  if (nome === "Ambos marcam: não") return gc === 0 || gf === 0;
  if (nome === `${casa} ou ${fora} (sem empate)`) return gc !== gf;
  m = nome.match(/^Vitória (.+)$/);
  if (m) return m[1] === casa ? gc > gf : m[1] === fora ? gf > gc : null;
  m = nome.match(/^(.+) ou empate$/);
  if (m) return m[1] === casa ? gc >= gf : m[1] === fora ? gf >= gc : null;
  m = nome.match(/^Handicap (.+) ([+-][\d.]+)$/);
  if (m) { const g = gols(m[1]!); if (g === null) return null; const o = m[1] === casa ? gf : gc; return g + Number(m[2]) > o; }
  m = nome.match(/^(.+) marca 2\+$/);
  if (m) { const g = gols(m[1]!); return g === null ? null : g >= 2; }
  m = nome.match(/^(.+) não marca$/);
  if (m) { const g = gols(m[1]!); return g === null ? null : g === 0; }
  m = nome.match(/^(.+) marca$/);
  if (m) { const g = gols(m[1]!); return g === null ? null : g > 0; }
  return null;
}

export type Palpite = { nome: string; prob: number; odd?: number };
export type JogoAvaliado = { casa: string; fora: string; gc: number; gf: number; palpites: Palpite[]; previsto?: { min: number; max: number } | null };

export function resumoAcertos(jogos: JogoAvaliado[]) {
  const porMercado = new Map<string, { total: number; acertos: number }>();
  let total = 0, acertos = 0, faixaTotal = 0, faixaAcertos = 0;
  const detalhes = jogos.map((j) => {
    const itens = j.palpites.map((p) => ({ ...p, ok: acertou(p.nome, j.casa, j.fora, j.gc, j.gf) })).filter((x) => x.ok !== null);
    for (const it of itens) {
      const tipo = /^(Vitória|Empate$)/.test(it.nome) ? "Resultado (1X2)" : /ou empate$|sem empate\)$/.test(it.nome) ? "Chance dupla" : /^Handicap/.test(it.nome) ? "Handicap" : /^Ambos marcam/.test(it.nome) ? it.nome : /gols$/.test(it.nome) ? it.nome : /não marca$/.test(it.nome) ? "Time não marca" : /2\+$/.test(it.nome) ? "Time marca 2+" : "Time marca";
      const c = porMercado.get(tipo) ?? { total: 0, acertos: 0 };
      c.total++; if (it.ok) c.acertos++;
      porMercado.set(tipo, c);
      total++; if (it.ok) acertos++;
    }
    let naFaixa: boolean | null = null;
    if (j.previsto) { naFaixa = j.gc + j.gf >= j.previsto.min && j.gc + j.gf <= j.previsto.max; faixaTotal++; if (naFaixa) faixaAcertos++; }
    return { casa: j.casa, fora: j.fora, placar: `${j.gc} × ${j.gf}`, itens, naFaixa };
  });
  const pct = (a: number, t: number) => (t ? Math.round((a / t) * 100) : 0);
  return {
    total, acertos, taxa: pct(acertos, total),
    faixa: { total: faixaTotal, acertos: faixaAcertos, taxa: pct(faixaAcertos, faixaTotal) },
    mercados: [...porMercado].map(([nome, c]) => ({ nome, ...c, taxa: pct(c.acertos, c.total) })).sort((a, b) => b.total - a.total),
    detalhes,
  };
}
