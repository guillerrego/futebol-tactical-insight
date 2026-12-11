import { temValor } from "./ev-minimo";
import { mesmoTime } from "./odds-99play";
import type { TotalNBA99 } from "./odds-99play-nba";
import { valorNBA } from "./nba-valor";
// Análise ao vivo / intervalo da NBA: lê o boxscore da ESPN durante o jogo, mede ritmo (posses) e
// aproveitamento e projeta o resto do jogo, misturando com a previsão de antes do jogo. Regras puras.

export type EstatAoVivoNBA = { id: string; nome: string; pontos: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; oreb: number; tov: number; quartos: number[] };
export type JogoAoVivoNBA = { estado: "pre" | "in" | "post"; periodo: number; relogio: string; intervalo: boolean; descricao: string; minutos: number; casa: EstatAoVivoNBA; fora: EstatAoVivoNBA };

/** Médias da liga usadas para "puxar" o que acontece em meio jogo para o normal (ritmo e pontos por posse). */
export const RITMO_LIGA_NBA = 99;
export const PONTOS_POR_POSSE_NBA = 1.14;
/** Desvio de pontos de um time e do total no jogo inteiro (os mesmos do pré-jogo); o do resto encolhe com o tempo. */
const DESVIO_TIME = 12, DESVIO_TOTAL = 18;
/** Diferença a partir da qual titulares tendem a sair (lavada) e até a qual o fim tem faltas e lances livres. */
export const LAVADA_AO_VIVO = 18, JOGO_APERTADO = 6;

type SummaryAoVivo = {
  header?: { competitions?: { status?: { period?: number; displayClock?: string; type?: { state?: string; name?: string; shortDetail?: string; detail?: string } };
    competitors?: { id?: string; homeAway?: string; score?: string | number; team?: { id?: string; displayName?: string }; linescores?: { displayValue?: string; value?: number }[] }[] }[] };
  boxscore?: { teams?: { team?: { id?: string }; statistics?: { name?: string; abbreviation?: string; label?: string; displayValue?: string }[] }[] };
};

const num = (v: unknown) => { const n = Number.parseFloat(String(v ?? "")); return Number.isFinite(n) ? n : 0; };
const par = (v: string | undefined): [number, number] => { const [a, b] = (v ?? "").split("-"); return [num(a), num(b)]; };

/** Minutos jogados pelo período e relógio da ESPN (12 por quarto, 5 por prorrogação). */
export function minutosJogadosNBA(periodo: number, relogio: string, intervalo: boolean): number {
  if (intervalo) return 24;
  if (periodo <= 0) return 0;
  const [mm, ss] = relogio.includes(":") ? relogio.split(":").map(num) as [number, number] : [0, num(relogio)];
  const resta = mm + ss / 60;
  if (periodo <= 4) return Math.round(((periodo - 1) * 12 + (12 - resta)) * 10) / 10;
  return Math.round((48 + (periodo - 5) * 5 + (5 - resta)) * 10) / 10;
}

/** Extrai do summary da ESPN o placar, os quartos e as estatísticas de cada time. */
export function lerAoVivoNBA(j: unknown): JogoAoVivoNBA | null {
  const s = j as SummaryAoVivo;
  const c = s.header?.competitions?.[0];
  const st = c?.status;
  const comps = c?.competitors ?? [];
  const casaC = comps.find((x) => x.homeAway === "home"), foraC = comps.find((x) => x.homeAway === "away");
  if (!casaC || !foraC) return null;
  const estatDe = (id: string) => {
    const t = s.boxscore?.teams?.find((x) => x.team?.id === id);
    const pega = (nomes: string[]) => t?.statistics?.find((e) => nomes.includes(e.name ?? "") || nomes.includes(e.abbreviation ?? "") || nomes.includes(e.label ?? ""))?.displayValue;
    const [fgm, fga] = par(pega(["fieldGoalsMade-fieldGoalsAttempted", "FG"]));
    const [tpm, tpa] = par(pega(["threePointFieldGoalsMade-threePointFieldGoalsAttempted", "3PT"]));
    const [ftm, fta] = par(pega(["freeThrowsMade-freeThrowsAttempted", "FT"]));
    return { fgm, fga, tpm, tpa, ftm, fta, oreb: num(pega(["offensiveRebounds", "OR"])), tov: num(pega(["turnovers", "totalTurnovers", "TO"])) };
  };
  const time = (x: NonNullable<typeof casaC>): EstatAoVivoNBA => {
    const id = x.team?.id ?? x.id ?? "";
    return { id, nome: x.team?.displayName ?? "—", pontos: num(x.score), quartos: (x.linescores ?? []).map((l) => num(l.value ?? l.displayValue)), ...estatDe(id) };
  };
  const nomeStatus = st?.type?.name ?? "";
  const intervalo = /HALFTIME/i.test(nomeStatus);
  const estado = st?.type?.state === "in" ? "in" : st?.type?.state === "post" ? "post" : "pre";
  const periodo = st?.period ?? 0, relogio = st?.displayClock ?? "0:00";
  return { estado, periodo, relogio, intervalo, descricao: st?.type?.shortDetail ?? st?.type?.detail ?? "",
    minutos: estado === "post" ? 48 : minutosJogadosNBA(periodo, relogio, intervalo), casa: time(casaC), fora: time(foraC) };
}

/** Posses estimadas: arremessos + 0,44 × lances livres − rebotes ofensivos + desperdícios. */
export const possesNBA = (t: EstatAoVivoNBA) => t.fga + 0.44 * t.fta - t.oreb + t.tov;

export type ProjecaoTimeNBA = { nome: string; atual: number; resto: number; final: number; desvio: number; posses: number; pontosPorPosse: number | null; tres: number | null; arremessos: number | null };
export type ProjecaoAoVivoNBA = {
  minutos: number; restante: number; ritmo: number | null; intensidade: "alta" | "normal" | "baixa" | null;
  diferenca: number; lavada: boolean; apertado: boolean;
  casa: ProjecaoTimeNBA; fora: ProjecaoTimeNBA; total: { atual: number; final: number; desvio: number }; motivos: string[];
};

/**
 * Projeção do resto do jogo. Para cada time: metade "ao vivo" (posses no ritmo de agora, puxado 40% para a média
 * da liga, × pontos por posse de agora, puxados 50% para a média) e metade a previsão de antes do jogo proporcional
 * ao tempo que falta. Lavada (18+) tira 4% do resto (titulares saem); jogo apertado (até 6) soma 1,5 ponto por
 * time no fim (faltas e lances livres). Precisa de pelo menos 12 minutos jogados.
 */
export function projecaoAoVivoNBA(j: JogoAoVivoNBA, pre: { casa: number; fora: number }): ProjecaoAoVivoNBA | null {
  if (j.estado !== "in" || j.minutos < 12 || j.periodo > 4) return null;
  const restante = Math.max(0, 48 - j.minutos), frac = restante / 48;
  const pc = possesNBA(j.casa), pf = possesNBA(j.fora);
  const temPosses = pc > 10 && pf > 10;
  const ritmo = temPosses ? Math.round((pc + pf) / 2 / j.minutos * 48 * 10) / 10 : null;
  const ritmoResto = ritmo === null ? null : 0.6 * ritmo + 0.4 * RITMO_LIGA_NBA;
  const diferenca = j.casa.pontos - j.fora.pontos;
  const lavada = Math.abs(diferenca) >= LAVADA_AO_VIVO, apertado = Math.abs(diferenca) <= JOGO_APERTADO;
  const proj = (t: EstatAoVivoNBA, posses: number, preJogo: number): ProjecaoTimeNBA => {
    const ppp = posses > 0 ? t.pontos / posses : null;
    const aoVivo = ritmoResto !== null && ppp !== null
      ? ritmoResto * restante / 48 * (0.5 * ppp + 0.5 * PONTOS_POR_POSSE_NBA)
      : t.pontos / j.minutos * restante;
    let resto = 0.5 * aoVivo + 0.5 * preJogo * frac;
    if (lavada) resto *= 0.96;
    if (apertado && j.minutos < 44) resto += 1.5;
    return { nome: t.nome, atual: t.pontos, resto: Math.round(resto * 10) / 10, final: Math.round((t.pontos + resto) * 10) / 10,
      desvio: Math.round(DESVIO_TIME * Math.sqrt(frac) * 10) / 10, posses: Math.round(posses),
      pontosPorPosse: ppp === null ? null : Math.round(ppp * 100) / 100,
      tres: t.tpa ? Math.round(t.tpm / t.tpa * 1000) / 10 : null, arremessos: t.fga ? Math.round(t.fgm / t.fga * 1000) / 10 : null };
  };
  const casa = proj(j.casa, pc, pre.casa), fora = proj(j.fora, pf, pre.fora);
  const intensidade = ritmo === null ? null : ritmo >= RITMO_LIGA_NBA + 4 ? "alta" : ritmo <= RITMO_LIGA_NBA - 4 ? "baixa" : "normal";
  const motivos: string[] = [];
  if (ritmo !== null) motivos.push(`ritmo de ${ritmo} posses por 48 min (${intensidade === "alta" ? "acelerado" : intensidade === "baixa" ? "lento" : "normal"}; liga ~${RITMO_LIGA_NBA})`);
  for (const t of [casa, fora]) {
    if (t.tres !== null && t.tres >= 45) motivos.push(`${t.nome} acertando ${t.tres}% de 3: tende a cair`);
    if (t.tres !== null && t.tres <= 28) motivos.push(`${t.nome} com ${t.tres}% de 3: tende a melhorar`);
  }
  if (lavada) motivos.push(`diferença de ${Math.abs(diferenca)}: titulares podem sair cedo`);
  else if (apertado) motivos.push("jogo apertado: fim costuma ter faltas e lances livres");
  return { minutos: j.minutos, restante, ritmo, intensidade, diferenca, lavada, apertado, casa, fora,
    total: { atual: casa.atual + fora.atual, final: Math.round((casa.final + fora.final) * 10) / 10, desvio: Math.round(DESVIO_TOTAL * Math.sqrt(frac) * 10) / 10 }, motivos };
}

function normal(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const p = 0.3989423 * Math.exp((-x * x) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

/** Chance (%) de terminar acima da linha, pela projeção final e o desvio do tempo que falta. */
export function chanceMaisAoVivo(final: number, desvio: number, linha: number): number {
  if (!(desvio > 0)) return final > linha ? 100 : 0;
  return Math.round((1 - normal((linha - final) / desvio)) * 1000) / 10;
}

export type LinhaAoVivo = { mercado: string; linha: number; sentido: "mais" | "menos"; prob: number };

/**
 * As melhores linhas: a "mais de" mais alta e a "menos de" mais baixa (linhas ,5) com a chance mínima, para o total
 * e para cada time — a casa costuma ter linhas parecidas; confira a odd.
 */
export function melhoresLinhasAoVivo(p: ProjecaoAoVivoNBA, minimo = 75): LinhaAoVivo[] {
  const out: LinhaAoVivo[] = [];
  const alvo = (atual: number, final: number, desvio: number, prefixo: string) => {
    let mais: LinhaAoVivo | null = null, menos: LinhaAoVivo | null = null;
    for (let l = Math.floor(atual) + 0.5; l <= final + 3 * desvio; l += 1) {
      const pm = chanceMaisAoVivo(final, desvio, l);
      if (pm >= minimo) mais = { mercado: `${prefixo}Mais de ${l} pontos`, linha: l, sentido: "mais", prob: pm };
      if (100 - pm >= minimo && !menos) menos = { mercado: `${prefixo}Menos de ${l} pontos`, linha: l, sentido: "menos", prob: Math.round((100 - pm) * 10) / 10 };
    }
    for (const x of [mais, menos]) if (x) out.push(x);
  };
  alvo(p.total.atual, p.total.final, p.total.desvio, "");
  alvo(p.casa.atual, p.casa.final, p.casa.desvio, `${p.casa.nome}: `);
  alvo(p.fora.atual, p.fora.final, p.fora.desvio, `${p.fora.nome}: `);
  return out;
}

export type OportunidadeAoVivo = LinhaAoVivo & { odd: number; ev: number; chanceAjustada: number };

/**
 * Cruza a projeção ao vivo com as linhas da 99play lidas na hora: cada lado de cada linha (total e pontos de cada
 * time), chance pela projeção, valor com a mesma mistura com a casa do pré-jogo. Só EV+ com a chance mínima,
 * do maior EV para o menor. Nomes de mercado iguais aos que a conferência automática entende.
 */
export function oportunidadesAoVivoNBA(p: ProjecaoAoVivoNBA, t: TotalNBA99, minimo = 70): OportunidadeAoVivo[] {
  const out: OportunidadeAoVivo[] = [];
  const avaliar = (linhas: { linha: number; mais: number; menos: number }[], final: number, desvio: number, prefixo: string, minusculo: boolean) => {
    for (const l of linhas) {
      const pm = chanceMaisAoVivo(final, desvio, l.linha);
      for (const [sentido, prob, odd] of [["mais", pm, l.mais], ["menos", Math.round((100 - pm) * 10) / 10, l.menos]] as const) {
        if (prob < minimo || !(odd > 1)) continue;
        const v = valorNBA(prob, odd);
        if (!temValor(v.ev)) continue; // EV ≥ 5% (pedido do usuário)
        const palavra = minusculo ? sentido : sentido === "mais" ? "Mais" : "Menos";
        out.push({ mercado: `${prefixo}${palavra} de ${l.linha} pontos`, linha: l.linha, sentido, prob, odd, ev: v.ev, chanceAjustada: v.chance });
      }
    }
  };
  const vistas = new Map<number, { linha: number; mais: number; menos: number }>();
  for (const l of [t, ...(t.variacoes ?? [])]) vistas.set(l.linha, { linha: l.linha, mais: l.mais, menos: l.menos });
  avaliar([...vistas.values()], p.total.final, p.total.desvio, "", false);
  for (const lt of t.times ?? []) {
    const lado = mesmoTime(lt.nome, p.casa.nome) ? p.casa : mesmoTime(lt.nome, p.fora.nome) ? p.fora : null;
    if (!lado) continue;
    const ls = new Map<number, { linha: number; mais: number; menos: number }>();
    for (const l of [lt, ...(lt.variacoes ?? [])]) ls.set(l.linha, { linha: l.linha, mais: l.mais, menos: l.menos });
    avaliar([...ls.values()], lado.final, lado.desvio, `${lado.nome}: `, true);
  }
  return out.sort((a, b) => b.ev - a.ev || b.prob - a.prob);
}
