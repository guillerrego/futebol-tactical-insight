// Força dos times (Elo) e gols esperados (xG) — pedido do usuário. Regras puras, sem rede.
import type { Pilar } from "./pilares-futebol";

const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const r1 = (n: number) => Math.round(n * 10) / 10;

// ---------- Elo ----------
export const ELO_INICIAL = 1500, ELO_K = 20, ELO_MANDO = 60, ELO_JOGOS_MIN = 10;
export type JogoElo = { data: string; casa_id: number; fora_id: number; gols_casa: number; gols_fora: number };
export type EloTime = { elo: number; jogos: number };

/**
 * Elo no estilo do futebol (World Football Elo / FiveThirtyEight): todo time começa em 1500; depois de cada jogo,
 * ganha ou perde K × (resultado − esperado) × multiplicador de saldo (vitória por 3 gols mexe mais que por 1,
 * menos quando o favorito já era muito favorito). Mando vale 60 pontos. Jogos em ordem de data.
 */
export function calcularElo(jogos: JogoElo[]): Map<number, EloTime> {
  const t = new Map<number, EloTime>();
  const pega = (id: number) => t.get(id) ?? { elo: ELO_INICIAL, jogos: 0 };
  for (const j of [...jogos].sort((a, b) => a.data.localeCompare(b.data))) {
    const c = pega(j.casa_id), f = pega(j.fora_id);
    const dif = c.elo + ELO_MANDO - f.elo;
    const esperado = 1 / (1 + 10 ** (-dif / 400));
    const res = j.gols_casa > j.gols_fora ? 1 : j.gols_casa === j.gols_fora ? 0.5 : 0;
    const saldo = Math.abs(j.gols_casa - j.gols_fora);
    const vencedorDif = res === 1 ? dif : res === 0 ? -dif : 0;
    const mult = saldo <= 1 ? 1 : Math.log(saldo + 1) * (2.2 / (vencedorDif * 0.001 + 2.2));
    const delta = ELO_K * mult * (res - esperado);
    t.set(j.casa_id, { elo: c.elo + delta, jogos: c.jogos + 1 });
    t.set(j.fora_id, { elo: f.elo - delta, jogos: f.jogos + 1 });
  }
  return t;
}

/** Chance esperada do mandante pelo Elo (vitória = 1, empate = ½). */
export const esperadoElo = (casa: number, fora: number) => 1 / (1 + 10 ** (-(casa + ELO_MANDO - fora) / 400));

/**
 * Ajuste pelo Elo: compara o esperado do Elo com o da fonte (vitória + ½ empate). 40% da diferença vira pontos de
 * vitória (±4) e 20% vira fator de gols (±5%). Só com 10+ jogos de cada time na base.
 */
export function ajusteElo(c: EloTime | undefined, f: EloTime | undefined, percent: { casa: number; empate: number; fora: number }, casa: string, fora: string) {
  if (!c || !f || c.jogos < ELO_JOGOS_MIN || f.jogos < ELO_JOGOS_MIN || percent.casa + percent.fora <= 0) return null;
  const e = esperadoElo(c.elo, f.elo), fonte = (percent.casa + percent.empate / 2) / 100;
  const delta = e - fonte;
  const vitoria = r1(lim(delta * 100 * 0.4, -4, 4));
  const fator = lim(1 + 0.2 * delta, 0.95, 1.05);
  const pilar: Pilar = { nome: "Força (Elo)", texto: `${casa} ${Math.round(c.elo)} × ${fora} ${Math.round(f.elo)} (com mando, ${casa} esperado ${Math.round(e * 100)}% contra ${Math.round(fonte * 100)}% da previsão; ${c.jogos} e ${f.jogos} jogos na base)`,
    efeito: Math.abs(vitoria) < 0.5 ? "neutro: confirma a previsão" : `favorece ${vitoria > 0 ? casa : fora} (+${Math.abs(vitoria)} pts)` };
  return { vitoria, fatorCasa: fator, fatorFora: 2 - fator, pilar };
}

// ---------- xG ----------
export const XG_JOGOS_MIN = 3;
/** xG de cada time num jogo: { idDoTime: xg }. Vazio quando a liga não tem xG na API. */
export type XgJogo = Record<string, number>;
export type JogoXg = { fixture: number; casa_id: number; fora_id: number };

/** Médias de xG criado e cedido nos jogos do time que têm xG. */
export function mediaXg(timeId: number, jogos: JogoXg[], xg: Map<number, XgJogo>) {
  const pro: number[] = [], contra: number[] = [];
  for (const j of jogos) {
    const x = xg.get(j.fixture), adv = j.casa_id === timeId ? j.fora_id : j.casa_id;
    const a = x?.[String(timeId)], b = x?.[String(adv)];
    if (a === undefined || b === undefined) continue;
    pro.push(a); contra.push(b);
  }
  const m = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  return pro.length >= XG_JOGOS_MIN ? { pro: m(pro), contra: m(contra), jogos: pro.length } : null;
}

/**
 * Ajuste pelo xG: gols esperados pelo xG = (xG criado do time + xG cedido do adversário) ÷ 2, comparado com a média
 * de gols da temporada (lc/lf). 35% da diferença vira fator (0,90 a 1,10): xG mede a qualidade das chances e tira
 * parte da sorte dos gols.
 */
export function ajusteXg(xc: { pro: number; contra: number; jogos: number } | null, xf: { pro: number; contra: number; jogos: number } | null, lc: number, lf: number, casa: string, fora: string) {
  if (!xc || !xf || lc <= 0 || lf <= 0) return null;
  const ec = (xc.pro + xf.contra) / 2, ef = (xf.pro + xc.contra) / 2;
  const fatorCasa = lim(1 + 0.35 * (ec / lc - 1), 0.9, 1.1), fatorFora = lim(1 + 0.35 * (ef / lf - 1), 0.9, 1.1);
  const pct = (f: number) => `${f >= 1 ? "+" : "−"}${Math.round(Math.abs(f - 1) * 100)}%`;
  const pilar: Pilar = { nome: "Gols esperados (xG)", texto: `Últimos ${xc.jogos} e ${xf.jogos} jogos com xG: ${casa} cria ${r1(xc.pro)} e cede ${r1(xc.contra)} · ${fora} cria ${r1(xf.pro)} e cede ${r1(xf.contra)} → ${casa} ${r1(ec)} × ${r1(ef)} ${fora} (temporada ${r1(lc)} × ${r1(lf)})`,
    efeito: Math.abs(fatorCasa - 1) < 0.02 && Math.abs(fatorFora - 1) < 0.02 ? "neutro: confirma a média de gols" : `gols de ${casa} ${pct(fatorCasa)} · de ${fora} ${pct(fatorFora)}` };
  return { fatorCasa, fatorFora, pilar };
}
