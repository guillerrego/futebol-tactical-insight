// Avisos no Telegram (pedido do usuário em 16/12/2026: "me informar as melhores oportunidades do dia fora do app").
// Monta o texto (HTML do Telegram) com as listas já guardadas do dia; só jogos que ainda não começaram.
import { linkEvento99 } from "./odds-99play";

export type PernaAviso = { esporte: "futebol" | "nba"; jogo: string; hora: string; mercado: string; chance: number; odd?: number; evento99?: number };
export type BlocoAviso = { titulo: string; linhas: string[] };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (o?: number) => (o ? ` @ ${o.toFixed(2).replace(".", ",")}` : "");
const pct = (c: number) => `${String(Math.round(c * 10) / 10).replace(".", ",")}%`;
const icone = (e: "futebol" | "nba") => (e === "nba" ? "🏀" : "⚽");

export function linhaPerna(p: PernaAviso, extra = ""): string {
  const link = p.evento99 ? ` <a href="${linkEvento99(p.evento99)}">99play</a>` : "";
  return `${icone(p.esporte)} ${hora(p.hora)} · ${esc(p.jogo)}\n   <b>${esc(p.mercado)}</b>${odd(p.odd)} · ${pct(p.chance)}${extra}${link}`;
}

export function linhaMultipla(nome: string, pernas: PernaAviso[], oddTotal: number, chance: number): string {
  return `<b>${esc(nome)}</b> · odd ${oddTotal.toFixed(2).replace(".", ",")} · ${pct(chance)}\n${pernas.map((p) => linhaPerna(p)).join("\n")}`;
}

/** Junta os blocos numa mensagem (o Telegram aceita até 4096 caracteres; corta blocos no fim se passar). */
export function montarMensagem(titulo: string, blocos: BlocoAviso[], rodape: string): string[] {
  const partes: string[] = [];
  let atual = `<b>${esc(titulo)}</b>`;
  for (const b of blocos.filter((x) => x.linhas.length)) {
    const txt = `\n\n<b>${esc(b.titulo)}</b>\n${b.linhas.join("\n\n")}`;
    if ((atual + txt).length > 3800) { partes.push(atual); atual = txt.trimStart(); } else atual += txt;
  }
  atual += `\n\n${rodape}`;
  partes.push(atual);
  return partes;
}

export const naoComecou = (p: { hora: string }, agora = Date.now()) => Date.parse(p.hora) > agora + 5 * 60_000;

/**
 * Família do mercado: o mesmo mercado com outra linha ou o outro lado ("Escanteios: Menos de 10.5", "Escanteios: Mais
 * de 11.5" → "Escanteios: ± de #"). Pedido do usuário em 16/12/2026: pode ter mais de um palpite por jogo, mas não o
 * mesmo mercado em várias linhas.
 */
export function familiaMercado(m: string): string {
  return m.replace(/\b(Mais|Menos|mais|menos)\b/g, "±").replace(/[+-]?\d+(?:[.,]\d+)?/g, "#").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Cerco "2 de 3" da múltipla 7,5+ (31/12/2026, pedido do usuário): a tripla + as 3 duplas, R$ 10 em cada.
 * Se 2 das 3 pernas batem, uma dupla paga e o dia fica perto do zero; se as 3 batem, ganham as 4.
 */
export function linhasCerco(pernas: PernaAviso[], oddTripla: number, casa?: string): string[] {
  if (pernas.length !== 3 || pernas.some((p) => !p.odd || p.odd <= 1)) return [];
  const o = pernas.map((p) => p.odd!);
  const nome = (p: PernaAviso) => esc(p.mercado);
  const f = (n: number) => n.toFixed(2).replace(".", ",");
  const reais = (n: number) => `R$ ${Math.round(n)}`;
  const pares: [number, number][] = [[0, 1], [0, 2], [1, 2]];
  const duplas = pares.map(([a, b]) => ({ a, b, odd: Math.round(o[a]! * o[b]! * 100) / 100 }));
  const todas = 10 * (oddTripla + duplas.reduce((s, d) => s + d.odd, 0));
  const dois = duplas.map((d) => 10 * d.odd);
  const ondeFazer = casa && casa !== "99play" ? ` (na ${casa === "1win" ? "1win" : "Velvet Spin"})` : "";
  return [
    `Faça 4 apostas de <b>R$ 10</b>${ondeFazer}, R$ 40 no total:`,
    `1) As 3 juntas — odd ${f(oddTripla)}`,
    ...duplas.map((d, i) => `${i + 2}) ${nome(pernas[d.a]!)} + ${nome(pernas[d.b]!)} — odd ${f(d.odd)}`),
    `✅ 3 acertos: recebe ~${reais(todas)} (lucro ~${reais(todas - 40)})`,
    `🟰 2 acertos: recebe ${reais(Math.min(...dois))} a ${reais(Math.max(...dois))} (perto do zero)`,
    `❌ 1 ou nenhum: perde os R$ 40`,
  ];
}
