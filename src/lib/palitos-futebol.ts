/**
 * Gráfico de palitos do futebol (16/12/2026, pedido do usuário): para um mercado do app, se ele teria batido em cada
 * um dos últimos 10 jogos de cada time. Só mercados que se conferem pelo placar (gols, ambos marcam, resultado, dupla
 * chance, handicap, marca/não marca, par/ímpar, combinações); escanteios, cartões e 1º tempo ficam sem gráfico.
 */
import { acertou } from "./acertos";
import type { Ultimos } from "./ultimos";

export type PalitoFut = { valor: number; hora: string; ok: boolean; texto: string };
export type GraficoFut = { time: string; jogos: PalitoFut[]; linha?: number | undefined; titulo: string };

export function palitosFutebol(mercado: string, casa: string, fora: string, uCasa?: Ultimos, uFora?: Ultimos): GraficoFut[] {
  if (/^(Escanteios|Cartões|1º tempo)/i.test(mercado)) return [];
  const temCasa = mercado.includes(casa), temFora = mercado.includes(fora);
  const alvos = temCasa !== temFora ? [temCasa ? "casa" : "fora"] as const : ["casa", "fora"] as const;
  const golsTime = mercado.match(/^(.+): (Mais|Menos) de ([\d.]+) gols$/);
  const golsJogo = mercado.match(/^(Mais|Menos) de ([\d.]+) gols$/);
  const out: GraficoFut[] = [];
  for (const lado of alvos) {
    const time = lado === "casa" ? casa : fora, outro = lado === "casa" ? fora : casa;
    const u = lado === "casa" ? uCasa : uFora;
    const jogos = (u?.dez ?? u?.jogos ?? []).slice(0, 10).reverse();
    if (!jogos.length) continue;
    // Do ponto de vista do time: ele é o "mandante" da conta, o adversário daquele jogo leva o nome do adversário de hoje.
    const pal = jogos.map((g) => ({ g, ok: acertou(mercado, time, outro, g.gp, g.gc) }));
    if (pal.some((p) => p.ok === null)) continue;
    const valor = (g: (typeof jogos)[number]) => (golsTime ? g.gp : golsJogo ? g.gp + g.gc : 1);
    out.push({
      time, linha: golsTime ? Number(golsTime[3]) : golsJogo ? Number(golsJogo[2]) : undefined,
      titulo: golsTime ? `${time} fez ${golsTime[2]!.toLowerCase()} de ${golsTime[3]!.replace(".", ",")} gols` : golsJogo ? `jogos do ${time}: ${golsJogo[1]!.toLowerCase()} de ${golsJogo[2]!.replace(".", ",")} gols` : `jogos do ${time}`,
      jogos: pal.map(({ g, ok }) => ({ valor: valor(g), hora: g.data, ok: !!ok, texto: golsTime || golsJogo ? String(valor(g)) : `${g.gp}-${g.gc}` })),
    });
  }
  return out;
}
