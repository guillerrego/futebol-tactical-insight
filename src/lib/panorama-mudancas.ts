/**
 * Diferenças entre dois panoramas do mesmo jogo (26/12/2026, pedido do usuário: refazer o panorama 50 min antes do
 * jogo e avisar no Telegram se algo mudou em relação ao da manhã/tarde).
 */
export type PanGuardado = { jogo: string; hora: string; geradoEm: string; palpites: { mercado: string; chance: number; odd?: number }[];
  desfalques?: { casa?: unknown[]; fora?: unknown[] } | null };

const nomeDesfalque = (x: unknown): string => typeof x === "string" ? x
  : x && typeof x === "object" ? String((x as Record<string, unknown>)["nome"] ?? (x as Record<string, unknown>)["jogador"] ?? (x as Record<string, unknown>)["player"] ?? "") : "";

/** Mudança de chance que conta como diferente (pontos percentuais). */
export const MUDANCA_CHANCE = 5;

export function diferencasPanorama(antes: PanGuardado, depois: PanGuardado) {
  const a = new Map(antes.palpites.map((p) => [p.mercado, p])), d = new Map(depois.palpites.map((p) => [p.mercado, p]));
  const entrou = depois.palpites.filter((p) => !a.has(p.mercado));
  const saiu = antes.palpites.filter((p) => !d.has(p.mercado));
  const mudou = depois.palpites.flatMap((p) => { const x = a.get(p.mercado); return x && Math.abs(x.chance - p.chance) >= MUDANCA_CHANCE ? [{ mercado: p.mercado, de: x.chance, para: p.chance }] : []; });
  const desf = (g: PanGuardado | undefined, lado: "casa" | "fora") => new Set((g?.desfalques?.[lado] ?? []).map(nomeDesfalque).filter(Boolean));
  // Desfalques só comparam quando os dois panoramas guardaram a lista (os antigos não guardavam).
  const comparaDesf = !!antes.desfalques && !!depois.desfalques;
  const novosDesfalques = comparaDesf ? (["casa", "fora"] as const).flatMap((lado) => [...desf(depois, lado)].filter((n) => !desf(antes, lado).has(n)).map((nome) => ({ lado, nome }))) : [];
  const voltaram = comparaDesf ? (["casa", "fora"] as const).flatMap((lado) => [...desf(antes, lado)].filter((n) => !desf(depois, lado).has(n)).map((nome) => ({ lado, nome }))) : [];
  return { entrou, saiu, mudou, novosDesfalques, voltaram, algo: entrou.length + saiu.length + mudou.length + novosDesfalques.length + voltaram.length > 0 };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pct = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")}%`;
const odd = (n?: number) => (n && n > 1 ? ` · odd ${n.toFixed(2).replace(".", ",")}` : "");

/** Mensagem do Telegram (HTML) com o que mudou. */
export function textoMudancas(antes: PanGuardado, depois: PanGuardado, dif: ReturnType<typeof diferencasPanorama>, link: string): string {
  const [casa = "", fora = ""] = depois.jogo.split(" × ");
  const hora = new Date(depois.hora).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const quando = new Date(antes.geradoEm).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const l = [`🔄 <b>Panorama mudou</b> — ${esc(depois.jogo)} (começa ${hora})`, `<i>Comparado com o panorama das ${quando}.</i>`, ""];
  for (const p of dif.entrou) l.push(`➕ Entrou: ${esc(p.mercado)} (${pct(p.chance)}${odd(p.odd)})`);
  for (const p of dif.saiu) l.push(`➖ Saiu: ${esc(p.mercado)} (era ${pct(p.chance)})`);
  for (const m of dif.mudou) l.push(`↕️ ${esc(m.mercado)}: ${pct(m.de)} → ${pct(m.para)}`);
  for (const x of dif.novosDesfalques) l.push(`🩹 Desfalque novo (${esc(x.lado === "casa" ? casa : fora)}): ${esc(x.nome)}`);
  for (const x of dif.voltaram) l.push(`✅ Voltou (${esc(x.lado === "casa" ? casa : fora)}): ${esc(x.nome)}`);
  if (depois.palpites.length) l.push("", "<b>Palpites agora:</b>", ...depois.palpites.map((p) => `• ${esc(p.mercado)} — ${pct(p.chance)}${odd(p.odd)}`));
  l.push("", `<a href="${link}">Abrir o app</a>`);
  return l.join("\n");
}
