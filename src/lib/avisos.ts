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
