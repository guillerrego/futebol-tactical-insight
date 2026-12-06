// "Must win": jogos em que o time precisa vencer, pela tabela (reta final de pontos corridos) ou pelo mata-mata
// (perdeu a ida). Regras puras, sem rede.

export type LinhaTabela = { timeId: number; time: string; pos: number; pts: number; jogos: number; desc?: string | null };
export type Situacao = { nivel: "must" | "pressao" | "sem-objetivo"; texto: string };

/** Reta final: só analisa quando faltam até 6 rodadas. */
export const RETA_FINAL = 6;
const REBAIXA = /relegation|rebaixa|descenso/i;

/** Rodadas que faltam para o time (incluindo o jogo de hoje) em turno e returno; null se a liga não for assim. */
export function rodadasRestantes(grupo: LinhaTabela[], jogos: number): number | null {
  const total = 2 * (grupo.length - 1);
  if (grupo.length < 6 || Math.max(...grupo.map((x) => x.jogos)) > total) return null;
  return total - jogos;
}

type Alvo = { nome: string; pts: number; rebaixamento: boolean };

/** Metas acima do time: escapar do rebaixamento, entrar em cada zona boa (Libertadores, Champions…) e o título. */
function alvos(grupo: LinhaTabela[], t: LinhaTabela): Alvo[] {
  const ordem = [...grupo].sort((a, b) => a.pos - b.pos);
  const out: Alvo[] = [];
  const primeiroRebaixado = ordem.find((x) => x.desc && REBAIXA.test(x.desc));
  if (primeiroRebaixado && t.pos >= primeiroRebaixado.pos) {
    const salvo = ordem.find((x) => x.pos === primeiroRebaixado.pos - 1);
    if (salvo) out.push({ nome: "escapar do rebaixamento", pts: salvo.pts, rebaixamento: true });
  }
  if (t.pos > 1) out.push({ nome: "o título", pts: ordem[0]!.pts, rebaixamento: false });
  // Última posição de cada zona boa (descrição que não é rebaixamento), acima do time.
  for (let i = 0; i < ordem.length; i++) {
    const x = ordem[i]!, prox = ordem[i + 1];
    if (!x.desc || REBAIXA.test(x.desc) || x.pos >= t.pos || x.pos === 1) continue;
    if (prox && prox.desc === x.desc) continue;
    out.push({ nome: `a vaga (${x.desc.replace(/^Promotion\s*-\s*/i, "")})`, pts: x.pts, rebaixamento: false });
  }
  return out;
}

/**
 * Situação de um time na reta final: "must" quando um empate tira a meta matematicamente mas a vitória mantém
 * (pts + 1 + 3 × (R − 1) < meta ≤ pts + 3R); "pressao" quando está a até 3 pontos de uma meta ou do rebaixamento
 * (faltando até 5); "sem-objetivo" quando não alcança mais nenhuma meta e não pode mais cair.
 */
export function situacaoNaTabela(grupo: LinhaTabela[], timeId: number): Situacao | null {
  const t = grupo.find((x) => x.timeId === timeId);
  if (!t) return null;
  const R = rodadasRestantes(grupo, t.jogos);
  if (R === null || R < 1 || R > RETA_FINAL) return null;
  const metas = alvos(grupo, t).filter((a) => a.pts <= t.pts + 3 * R);
  const must = metas.find((a) => t.pts + 1 + 3 * (R - 1) < a.pts);
  const faltam = R === 1 ? "última rodada" : `faltam ${R} rodadas`;
  if (must) return { nivel: "must", texto: `${t.time} precisa vencer para seguir na briga por ${must.nome} (${faltam}, ${must.pts - t.pts} pontos atrás)` };
  const ordem = [...grupo].sort((a, b) => a.pos - b.pos);
  const zonaRebaixamento = ordem.find((x) => x.desc && REBAIXA.test(x.desc));
  if (R <= 5) {
    const perto = metas.find((a) => a.pts - t.pts <= 3);
    if (perto) return { nivel: "pressao", texto: `${t.time} briga por ${perto.nome} (${faltam}, ${perto.pts - t.pts === 0 ? "empatado em pontos" : `${perto.pts - t.pts} pontos atrás`})` };
    if (zonaRebaixamento && t.pos < zonaRebaixamento.pos && t.pts - zonaRebaixamento.pts <= 3) return { nivel: "pressao", texto: `${t.time} foge do rebaixamento (${faltam}, ${t.pts - zonaRebaixamento.pts} pontos acima da zona)` };
  }
  const podeCair = zonaRebaixamento ? t.pos >= zonaRebaixamento.pos || zonaRebaixamento.pts + 3 * R >= t.pts : false;
  if (!metas.length && !podeCair && t.pos > 1) return { nivel: "sem-objetivo", texto: `${t.time} sem objetivo na tabela (não alcança mais vaga nem cai)` };
  return null;
}

const MATA_MATA = /final|semi|quarter|round of|oitava|quarta|play-?off|knockout|1\/8|1\/4|1\/2/i;
const NAO_MATA_MATA = /group|grupo|regular|league stage|fase de liga|matchday/i;

/**
 * Mata-mata em dois jogos: se houve confronto entre os dois nos 21 dias antes deste, foi a ida; quem perdeu a ida
 * precisa vencer (ao menos para levar aos pênaltis/prorrogação). `confrontos` já na orientação de hoje (gc = mandante).
 */
export function situacaoMataMata(rodada: string | undefined, hora: string, casa: string, fora: string, confrontos: { data: string; gc: number; gf: number }[] | undefined): { casa?: Situacao; fora?: Situacao } {
  if (!rodada || !MATA_MATA.test(rodada) || NAO_MATA_MATA.test(rodada)) return {};
  const ida = (confrontos ?? []).find((c) => { const d = Date.parse(hora) - Date.parse(c.data); return d > 0 && d <= 21 * 86_400_000; });
  if (!ida || ida.gc === ida.gf) return {};
  const placar = `${ida.gc}×${ida.gf}`;
  return ida.gc < ida.gf
    ? { casa: { nivel: "must", texto: `${casa} precisa reverter: perdeu a ida por ${ida.gf}×${ida.gc}` } }
    : { fora: { nivel: "must", texto: `${fora} precisa reverter: perdeu a ida por ${placar}` } };
}
