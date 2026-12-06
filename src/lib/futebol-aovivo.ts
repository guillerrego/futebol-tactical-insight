// Futebol ao vivo: lê o jogo da API-Football (placar, minuto, eventos, estatísticas) e projeta gols e escanteios
// até o apito final, misturando o ritmo de agora com a previsão de antes do jogo. Regras puras.

export type EstatAoVivoFut = { escanteios: number; chutes: number; noGol: number; posse: number; faltas: number; cartoes: number };
export type EventoFut = { minuto: number; tipo: "gol" | "cartao" | "vermelho" | "substituicao" | "var" | "outro"; time: "casa" | "fora"; texto: string };
export type JogoAoVivoFut = { status: string; minuto: number; emAndamento: boolean; encerrado: boolean; gc: number; gf: number; casa: string; fora: string;
  eventos: EventoFut[]; stats: { casa: EstatAoVivoFut; fora: EstatAoVivoFut } | null; lidoEm: string };

const EM_JOGO = new Set(["1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT"]);
const n = (v: unknown) => Number.parseFloat(String(v ?? 0)) || 0;

export function lerJogoAoVivoFut(r: any): JogoAoVivoFut | null {
  if (!r?.fixture?.id) return null;
  const casaId = r.teams?.home?.id;
  const status = r.fixture.status?.short ?? "";
  const lado = (id: number) => (id === casaId ? "casa" : "fora");
  const eventos: EventoFut[] = (r.events ?? []).map((e: any) => {
    const tipo = e.type === "Goal" ? "gol" : e.type === "Card" ? (/red/i.test(e.detail ?? "") ? "vermelho" : "cartao") : e.type === "subst" ? "substituicao" : e.type === "Var" ? "var" : "outro";
    return { minuto: n(e.time?.elapsed) + n(e.time?.extra), tipo, time: lado(e.team?.id), texto: `${e.player?.name ?? ""}${e.detail ? ` (${e.detail})` : ""}`.trim() };
  });
  const st = (id: number): EstatAoVivoFut | null => {
    const s = (r.statistics ?? []).find((x: any) => x.team?.id === id)?.statistics as { type: string; value: unknown }[] | undefined;
    if (!s) return null;
    const v = (t: string) => n(s.find((x) => x.type === t)?.value);
    return { escanteios: v("Corner Kicks"), chutes: v("Total Shots"), noGol: v("Shots on Goal"), posse: v("Ball Possession"), faltas: v("Fouls"), cartoes: v("Yellow Cards") + v("Red Cards") };
  };
  const sc = st(casaId), sf = st(r.teams?.away?.id);
  return { status, minuto: n(r.fixture.status?.elapsed), emAndamento: EM_JOGO.has(status), encerrado: ["FT", "AET", "PEN"].includes(status),
    // Placar dos 90 minutos (sem prorrogação), como no resto do app.
    gc: ["AET", "PEN"].includes(status) && typeof r.score?.fulltime?.home === "number" ? r.score.fulltime.home : n(r.goals?.home),
    gf: ["AET", "PEN"].includes(status) && typeof r.score?.fulltime?.away === "number" ? r.score.fulltime.away : n(r.goals?.away),
    casa: r.teams?.home?.name ?? "", fora: r.teams?.away?.name ?? "", eventos, stats: sc && sf ? { casa: sc, fora: sf } : null, lidoEm: new Date().toISOString() };
}

const fat = (k: number) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return f; };
const poissonAte = (l: number, k: number) => { let s = 0; for (let i = 0; i <= k; i++) s += Math.exp(-l) * l ** i / fat(i); return s; };
function normal(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const p = 0.3989423 * Math.exp((-x * x) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
const r1 = (x: number) => Math.round(x * 10) / 10;

export type ProjecaoFut = { restante: number; ritmo: number; golsRestantes: number; escRestantes: number | null; golsFinal: number; escFinal: number | null;
  linhasGols: { linha: number; mais: number }[]; linhasEsc: { linha: number; mais: number }[]; motivos: string[] };

/**
 * Até o apito final (90 + ~4 de acréscimo): gols restantes = gols esperados do jogo × tempo restante × ritmo, onde
 * ritmo = ½ + ½ × (chutes no gol de agora / esperados até aqui), limitado a 0,7–1,4; quem está perdendo depois dos
 * 60 minutos acelera (+10%) e expulsão muda o equilíbrio. Escanteios: ½ ritmo de agora + ½ média esperada.
 */
export function projetarAoVivoFut(j: JogoAoVivoFut, pre: { lc: number; lf: number; escanteios?: number | null }): ProjecaoFut | null {
  if (!j.emAndamento || j.minuto < 1 || !(pre.lc + pre.lf > 0)) return null;
  const minuto = Math.min(j.minuto, 90), restante = Math.max(0, 94 - (j.status === "HT" ? 45 : minuto));
  const jogado = j.status === "HT" ? 45 : minuto;
  const motivos: string[] = [];
  let ritmo = 1;
  if (j.stats && jogado >= 10) {
    const esperadoNoGol = (pre.lc + pre.lf) * 3.3 * jogado / 90;
    const noGol = j.stats.casa.noGol + j.stats.fora.noGol;
    ritmo = Math.min(1.4, Math.max(0.7, 0.5 + 0.5 * (esperadoNoGol > 0 ? noGol / esperadoNoGol : 1)));
    motivos.push(`${noGol} chutes no gol até aqui (esperado ~${r1(esperadoNoGol)}): ritmo ${ritmo >= 1.1 ? "acima" : ritmo <= 0.9 ? "abaixo" : "dentro"} do previsto`);
  }
  let lc = pre.lc, lf = pre.lf;
  if (jogado >= 60 && j.gc !== j.gf) { if (j.gc < j.gf) lc *= 1.1; else lf *= 1.1; motivos.push(`${j.gc < j.gf ? j.casa : j.fora} perdendo depois dos 60': tende a se lançar ao ataque`); }
  const vermelhos = (t: "casa" | "fora") => j.eventos.filter((e) => e.tipo === "vermelho" && e.time === t).length;
  if (vermelhos("casa") || vermelhos("fora")) {
    lc *= 1 - 0.25 * vermelhos("casa") + 0.15 * vermelhos("fora"); lf *= 1 - 0.25 * vermelhos("fora") + 0.15 * vermelhos("casa");
    motivos.push(`expulsão: ${vermelhos("casa") ? j.casa : j.fora} com um a menos`);
  }
  const golsRestantes = (lc + lf) * ritmo * restante / 90;
  const atual = j.gc + j.gf;
  const linhasGols = [0, 1, 2].map((k) => ({ linha: atual + k + 0.5, mais: r1((1 - poissonAte(golsRestantes, k)) * 100) }));
  let escRestantes: number | null = null, escFinal: number | null = null;
  const linhasEsc: { linha: number; mais: number }[] = [];
  if (j.stats && jogado >= 10) {
    const escAgora = j.stats.casa.escanteios + j.stats.fora.escanteios;
    const taxaPre = (pre.escanteios ?? 10) / 90;
    escRestantes = r1((0.5 * escAgora / jogado + 0.5 * taxaPre) * restante);
    escFinal = r1(escAgora + escRestantes);
    const sd = Math.sqrt(Math.max(1, escRestantes) * 1.35);
    for (let k = 0; k <= 4; k++) { const l = escAgora + k + 0.5; linhasEsc.push({ linha: l, mais: r1((1 - normal((l - escAgora - escRestantes) / sd)) * 100) }); }
    motivos.push(`${escAgora} escanteios até aqui (${r1(escAgora / jogado * 90)} no ritmo de 90 min)`);
  }
  return { restante, ritmo: r1(ritmo), golsRestantes: r1(golsRestantes), escRestantes, golsFinal: r1(atual + golsRestantes), escFinal, linhasGols, linhasEsc, motivos };
}
