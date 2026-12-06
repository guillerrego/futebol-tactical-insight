// Os 5 pontos que entram nos palpites de futebol: escalações e desfalques, retrospecto e fase, poder ofensivo e
// defensivo, confronto direto e duelo tático. Cada um vira um pequeno ajuste (limitado) nas probabilidades e
// uma linha de explicação. Dados da resposta "predictions" da API-Football (+ escalação quando sai). Regras puras.
import { acertouFutebol, comConfronto } from "./palpites-dia";

export type Pilar = { nome: string; texto: string; efeito: string };
export type AjustePilares = { vitoria: number; fatorCasa: number; fatorFora: number };
export type Escalacao = { casa?: string | null; fora?: string | null };

const pct = (v: unknown) => Number(String(v ?? "").replace("%", "")) || 0;
const lim = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const r1 = (x: number) => Math.round(x * 10) / 10;
const forma = (s: unknown) => String(s ?? "").slice(-5).replace(/W/g, "V").replace(/D/g, "E").replace(/L/g, "D");
/** Formação mais usada e se é de ataque, equilíbrio ou defesa. */
function formacao(lineups: unknown): { f: string; estilo: "ofensiva" | "equilibrada" | "defensiva" } | null {
  const l = Array.isArray(lineups) ? [...(lineups as { formation?: string; played?: number }[])].sort((a, b) => (b.played ?? 0) - (a.played ?? 0))[0] : undefined;
  return l?.formation ? { f: l.formation, estilo: estiloFormacao(l.formation) } : null;
}
export function estiloFormacao(f: string): "ofensiva" | "equilibrada" | "defensiva" {
  if (/^5-|^4-5-1$|^4-1-4-1$|^5-4-1|^5-3-2/.test(f)) return "defensiva";
  if (/^3-4-3|^4-3-3|^3-4-1-2|^4-2-3-1|^3-4-2-1|^4-2-4/.test(f)) return "ofensiva";
  return "equilibrada";
}

/**
 * Calcula os 5 pontos e o ajuste: `vitoria` = pontos percentuais tirados do visitante e dados ao mandante (−6 a +6),
 * `fatorCasa`/`fatorFora` multiplicam os gols esperados de cada time (0,88 a 1,12).
 */
export function pilaresFutebol(raw: any, casa: string, fora: string, desf: { casa: number; fora: number }, confrontos: { data: string; gc: number; gf: number }[], escalacao?: Escalacao, lc = 0, lf = 0): { pilares: Pilar[]; ajuste: AjustePilares } {
  const cmp = raw?.comparison ?? {}, hC = raw?.teams?.home, hF = raw?.teams?.away;
  const pilares: Pilar[] = [];
  const nome = (v: number) => (v > 0 ? casa : fora);
  const ptsTxt = (v: number) => (Math.abs(v) < 0.5 ? "neutro" : `favorece ${nome(v)} (+${r1(Math.abs(v))} pts)`);

  // 1. Escalações e desfalques
  const vDesf = lim((desf.fora - desf.casa) * 0.8, -4, 4);
  const fCasaEsc = escalacao?.casa ? ` · escalação confirmada ${escalacao.casa}` : "", fForaEsc = escalacao?.fora ? ` (${escalacao.fora})` : "";
  pilares.push({ nome: "Escalações e desfalques", texto: `${casa}: ${desf.casa} desfalque${desf.casa === 1 ? "" : "s"} · ${fora}: ${desf.fora}${fCasaEsc}${fForaEsc}${escalacao?.casa ? "" : " · escalação sai ~1h antes"}`, efeito: ptsTxt(vDesf) });

  // 2. Retrospecto e fase
  const fC = pct(cmp.form?.home), fF = pct(cmp.form?.away);
  const vFase = fC + fF > 0 ? lim((fC - fF) / 100 * 6, -3, 3) : 0;
  pilares.push({ nome: "Retrospecto e fase", texto: `${casa} ${forma(hC?.league?.form) || "—"} (fase ${fC || "?"}%) · ${fora} ${forma(hF?.league?.form) || "—"} (fase ${fF || "?"}%)`, efeito: ptsTxt(vFase) });

  // 3. Poder ofensivo e defensivo
  const aC = pct(cmp.att?.home), aF = pct(cmp.att?.away), dC = pct(cmp.def?.home), dF = pct(cmp.def?.away);
  const vPoder = aC + aF + dC + dF > 0 ? lim(((aC - aF) + (dC - dF)) / 200 * 6, -3, 3) : 0;
  const g = (t: any, k: "for" | "against") => pct(t?.last_5?.goals?.[k]?.average);
  const espC = (g(hC, "for") + g(hF, "against")) / 2, espF = (g(hF, "for") + g(hC, "against")) / 2;
  const fGolsC = lc > 0 && espC > 0 ? lim(1 + 0.3 * (espC / lc - 1), 0.92, 1.08) : 1, fGolsF = lf > 0 && espF > 0 ? lim(1 + 0.3 * (espF / lf - 1), 0.92, 1.08) : 1;
  pilares.push({ nome: "Poder ofensivo e defensivo", texto: `Ataque ${casa} ${aC || "?"}% × ${fora} ${aF || "?"}% · defesa ${casa} ${dC || "?"}% × ${fora} ${dF || "?"}% · últimos 5: ${casa} faz ${r1(g(hC, "for"))} e sofre ${r1(g(hC, "against"))}, ${fora} faz ${r1(g(hF, "for"))} e sofre ${r1(g(hF, "against"))}`,
    efeito: [ptsTxt(vPoder), Math.abs(fGolsC * fGolsF - 1) >= 0.02 ? `${fGolsC * fGolsF > 1 ? "mais" : "menos"} gols (${fGolsC * fGolsF > 1 ? "+" : ""}${Math.round((fGolsC * fGolsF - 1) * 100)}%)` : ""].filter(Boolean).join(" · ") });

  // 4. Confronto direto (o ajuste por mercado é aplicado em `ajustarMercadoPorConfronto`)
  const v = confrontos.filter((c) => c.gc > c.gf).length, e = confrontos.filter((c) => c.gc === c.gf).length;
  pilares.push({ nome: "Confronto direto", texto: confrontos.length ? `${confrontos.length} jogos: ${casa} ${v} V · ${e} E · ${confrontos.length - v - e} D · ${r1(confrontos.reduce((s, c) => s + c.gc + c.gf, 0) / confrontos.length)} gols por jogo` : "sem confrontos recentes",
    efeito: confrontos.length ? `cada mercado se aproxima do que aconteceu nos confrontos (peso até ${Math.round(25 * confrontos.length / (confrontos.length + 5))}%)` : "neutro" });

  // 5. Duelo tático
  const tC = formacao(hC?.league?.lineups), tF = formacao(hF?.league?.lineups);
  const jogos = (t: any) => pct(t?.league?.fixtures?.played?.total);
  const taxa = (t: any, k: "clean_sheet" | "failed_to_score") => (jogos(t) ? pct(t?.league?.[k]?.total) / jogos(t) : 0);
  const travado = taxa(hC, "clean_sheet") + taxa(hF, "clean_sheet") + taxa(hC, "failed_to_score") + taxa(hF, "failed_to_score");
  let fTatico = 1;
  const ofensivos = [tC, tF].filter((x) => x?.estilo === "ofensiva").length, defensivos = [tC, tF].filter((x) => x?.estilo === "defensiva").length;
  if (ofensivos === 2 && travado < 1) fTatico = 1.04;
  else if (defensivos >= 1 && travado > 1.2) fTatico = 0.94;
  else if (travado > 1.4) fTatico = 0.96;
  else if (travado > 0 && travado < 0.6) fTatico = 1.03;
  pilares.push({ nome: "Duelo tático", texto: `${casa} ${tC ? `${tC.f} (${tC.estilo})` : "—"} × ${fora} ${tF ? `${tF.f} (${tF.estilo})` : "—"} · sem sofrer gol: ${casa} ${Math.round(taxa(hC, "clean_sheet") * 100)}%, ${fora} ${Math.round(taxa(hF, "clean_sheet") * 100)}% · não marcou: ${casa} ${Math.round(taxa(hC, "failed_to_score") * 100)}%, ${fora} ${Math.round(taxa(hF, "failed_to_score") * 100)}%`,
    efeito: fTatico === 1 ? "neutro" : fTatico > 1 ? `jogo aberto: mais gols (+${Math.round((fTatico - 1) * 100)}%)` : `jogo travado: menos gols (−${Math.round((1 - fTatico) * 100)}%)` });

  return { pilares, ajuste: { vitoria: r1(lim(vDesf + vFase + vPoder, -6, 6)), fatorCasa: lim(fGolsC * fTatico, 0.88, 1.12), fatorFora: lim(fGolsF * fTatico, 0.88, 1.12) } };
}

/** Confronto direto aplicado a um mercado: aproxima a chance da frequência nos confrontos (mesma regra do 4 do dia). */
export function ajustarMercadoPorConfronto(nome: string, prob: number, casa: string, fora: string, confrontos: { gc: number; gf: number }[]): number {
  const cs = confrontos.map((c) => acertouFutebol(nome, casa, fora, c.gc, c.gf)).filter((x): x is boolean => x !== null);
  return comConfronto(prob, cs.filter(Boolean).length, cs.length);
}
