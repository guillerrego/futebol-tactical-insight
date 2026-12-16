// Bilhete da 99play pelo Telegram (pedido do usuário em 16/12/2026): a IA lê o print e devolve as apostas; aqui fica
// a parte sem rede — ler a resposta, padronizar os nomes dos mercados e trocar os nomes dos times pelos do app.

export type PernaLida = { esporte: "futebol" | "nba"; casa: string; fora: string; mercado: string; odd: number | null };
export type ApostaLida = { valor: number | null; oddTotal: number | null; status: "pendente" | "ganhou" | "perdeu" | "anulada"; pernas: PernaLida[] };

export const INSTRUCOES_BILHETE = `Você lê o print de um bilhete de aposta da casa 99play (futebol ou NBA). Pode haver uma ou mais apostas.
Para cada aposta devolva: valor apostado em reais, odd total, situação (pendente, ganhou, perdeu ou anulada — se o
bilhete mostrar) e as seleções. Para cada seleção: esporte ("futebol" ou "nba"), time da casa e time visitante como
escritos no bilhete (no futebol a casa vem primeiro em "A vs. B"; na NBA a 99play também escreve "Casa vs. Visitante"),
a odd da seleção e o mercado escrito num destes formatos (use os nomes dos times):
- Futebol: "Vitória TIME", "Empate", "TIME ou empate", "Mais de L gols", "Menos de L gols", "Ambos marcam: sim",
  "Ambos marcam: não", "TIME marca", "TIME não marca", "TIME: Mais de L gols", "TIME: Menos de L gols",
  "Escanteios: Mais de L", "Escanteios: Menos de L", "Cartões: Mais de L", "Cartões: Menos de L", "Handicap TIME -L".
- NBA: "Mais de L pontos", "Menos de L pontos" (total do jogo), "TIME: mais de L pontos", "TIME: menos de L pontos",
  "Vitória TIME", "Handicap TIME -L" ou "Handicap TIME +L".
Use ponto como separador decimal nas linhas (2.5, 224.5). Se o mercado não couber em nenhum formato, escreva-o como
está no bilhete. Use só o que aparece no print. Responda APENAS com JSON:
{"apostas":[{"valor":10,"oddTotal":3.62,"status":"pendente","pernas":[{"esporte":"futebol","casa":"Girona","fora":"Alavés","mercado":"Girona ou empate","odd":1.5}]}]}
Se não for um bilhete de aposta, responda {"apostas":[]}.`;

const num = (v: unknown) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : null; };

/** Lê o JSON da IA; descarta o que não fizer sentido. */
export function lerBilhete(texto: string): ApostaLida[] {
  const ini = texto.indexOf("{"), fim = texto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return [];
  let j: { apostas?: unknown };
  try { j = JSON.parse(texto.slice(ini, fim + 1)); } catch { return []; }
  const lista = Array.isArray(j.apostas) ? j.apostas as Record<string, unknown>[] : [];
  return lista.flatMap((a) => {
    const pernas = (Array.isArray(a["pernas"]) ? a["pernas"] as Record<string, unknown>[] : []).flatMap((p): PernaLida[] => {
      const casa = String(p["casa"] ?? "").trim(), fora = String(p["fora"] ?? "").trim(), mercado = String(p["mercado"] ?? "").trim().replace(/(\d),(\d)/g, "$1.$2");
      if (!casa || !fora || !mercado) return [];
      return [{ esporte: p["esporte"] === "nba" ? "nba" : "futebol", casa, fora, mercado: mercado.slice(0, 200), odd: num(p["odd"]) }];
    });
    if (!pernas.length) return [];
    const st = String(a["status"] ?? "").toLowerCase();
    const status = st === "ganhou" || st === "perdeu" || st === "anulada" ? st : "pendente";
    return [{ valor: num(a["valor"]), oddTotal: num(a["oddTotal"]), status, pernas }];
  });
}

/** Troca os nomes dos times do bilhete pelos do app dentro do mercado ("Vitória Alavés" → "Vitória Alaves"). */
export function mercadoComNomesDoApp(mercado: string, bilhete: { casa: string; fora: string }, app: { casa: string; fora: string }): string {
  let m = mercado;
  for (const [de, para] of [[bilhete.casa, app.casa], [bilhete.fora, app.fora]] as const) if (de && para && de !== para) m = m.split(de).join(para);
  return m;
}
