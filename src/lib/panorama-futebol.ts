/**
 * Estatísticas do "🧠 Panorama da partida" (pedido do usuário): os palpites da seção "Palpites mais coerentes" do
 * texto da IA, achados pelos nomes exatos dos mercados que o app mandou para ela (até 3).
 */
export type PalpitePanorama = { mercado: string; chance: number };
export const MAX_PALPITES_PANORAMA = 3;

export function palpitesDoPanorama(texto: string, mercados: { nome: string; prob: number }[]): PalpitePanorama[] {
  const i = texto.search(/#+\s*Palpites mais coerentes/i);
  if (i < 0) return [];
  const resto = texto.slice(i).replace(/^#+[^\n]*\n?/, "");
  let secao = resto.split(/\n#+\s/)[0] ?? "";
  const out: PalpitePanorama[] = [];
  // Nomes mais longos primeiro ("Mais de 1.5 gols" não pode casar dentro de "Flamengo: Mais de 1.5 gols").
  const nomes = [...new Map(mercados.map((m) => [m.nome, m])).values()].sort((a, b) => b.nome.length - a.nome.length);
  const achados: { pos: number; m: PalpitePanorama }[] = [];
  for (const m of nomes) {
    const variantes = [m.nome, m.nome.replace(/(\d)\.(\d)/g, "$1,$2")];
    for (const v of variantes) {
      const pos = secao.indexOf(v);
      if (pos < 0) continue;
      achados.push({ pos, m: { mercado: m.nome, chance: Math.round(m.prob * 10) / 10 } });
      secao = secao.slice(0, pos) + " ".repeat(v.length) + secao.slice(pos + v.length);
      break;
    }
  }
  for (const a of achados.sort((x, y) => x.pos - y.pos)) if (out.length < MAX_PALPITES_PANORAMA) out.push(a.m);
  return out;
}
