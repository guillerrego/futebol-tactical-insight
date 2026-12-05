// Conferência automática das apostas da NBA pelo boxscore final da ESPN. Regras puras.
// Entende os nomes de mercado que o app gera:
//   jogador: "Fulano · 15+ pontos" ou "Fulano: 8+ rebotes" (pontos, rebotes, assistências, cestas de 3 e as
//            combinadas "pontos + rebotes", "pontos + assistências", "rebotes + assistências", "pontos + rebotes + assistências")
//   time:    "Atlanta Hawks: mais de 110.5 pontos"
//   total:   "Mais de 220.5 pontos", "Total do jogo: menos de 230.5 pontos"
//   vencedor:"Vitória Atlanta Hawks"
import { valorEstatNBA, type BoxscoreCompactoNBA, type EstatNBA } from "./nba-jogadores";

export type ResultadoPernaNBA = "ganhou" | "perdeu" | "anulada" | null;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const ESTAT: Record<string, EstatNBA> = { pontos: "pts", rebotes: "reb", "assistencias": "ast", "cestas de 3": "tres",
  "pontos rebotes": "pr", "pontos assistencias": "pa", "rebotes assistencias": "ra", "pontos rebotes assistencias": "pra" };
/** Nome da estatística no fim do mercado (combinadas primeiro). */
export const RE_ESTAT_NBA = "(pontos \\+ rebotes \\+ assist[eê]ncias|pontos \\+ rebotes|pontos \\+ assist[eê]ncias|rebotes \\+ assist[eê]ncias|pontos|rebotes|assist[eê]ncias|cestas de 3)";
const numero = (s: string) => Number(s.replace(",", "."));

/** Time do boxscore pelo nome (igual ou um contido no outro, ex.: "Hawks" × "Atlanta Hawks"). */
function timePorNome(box: BoxscoreCompactoNBA, nome: string): string | null {
  const alvo = norm(nome);
  for (const [id, n] of Object.entries(box.nomes ?? {})) {
    const t = norm(n);
    if (t === alvo || t.endsWith(` ${alvo}`) || alvo.endsWith(` ${t}`)) return id;
  }
  return null;
}
const pontosDo = (box: BoxscoreCompactoNBA, id: string) => (box.times[id] ?? []).reduce((s, p) => s + p.linha.pts, 0);

/** Resultado de uma perna da NBA; null quando o nome do mercado não é reconhecido (fica para conferir à mão). */
export function liquidarMercadoNBA(mercado: string, box: BoxscoreCompactoNBA): ResultadoPernaNBA {
  const m = mercado.trim();
  // Jogador: "Nome · 15+ pontos" / "Nome: 15+ pontos"
  const j = m.match(new RegExp(`^(.+?)\\s*[·:]\\s*(\\d+)\\+\\s*${RE_ESTAT_NBA}$`, "i"));
  if (j) {
    const estat = ESTAT[norm(j[3]!)];
    if (!estat) return null;
    const alvo = norm(j[1]!);
    const p = Object.values(box.times).flat().find((x) => norm(x.nome) === alvo);
    if (!p) return "anulada"; // não entrou em quadra
    return valorEstatNBA(p.linha, estat) >= Number(j[2]) ? "ganhou" : "perdeu";
  }
  // Pontos: "[Prefixo: ]mais|menos de L pontos"
  const t = m.match(/^(?:(.+?)\s*:\s*)?(mais|menos) de (\d+(?:[.,]\d+)?) pontos$/i);
  if (t) {
    const prefixo = t[1]?.trim();
    const linha = numero(t[3]!);
    let valor: number;
    if (!prefixo || norm(prefixo) === "total do jogo") valor = Object.keys(box.times).reduce((s, id) => s + pontosDo(box, id), 0);
    else {
      const id = timePorNome(box, prefixo);
      if (!id) return null;
      valor = pontosDo(box, id);
    }
    if (valor === linha) return "anulada";
    return (t[2]!.toLowerCase() === "mais" ? valor > linha : valor < linha) ? "ganhou" : "perdeu";
  }
  // Handicap (spread): "Handicap Time -5.5" — a diferença do time mais a linha decide.
  const h = m.match(/^handicap (.+) ([+-]\d+(?:[.,]\d+)?)$/i);
  if (h) {
    const id = timePorNome(box, h[1]!);
    const outro = id ? Object.keys(box.times).find((k) => k !== id) : undefined;
    if (!id || !outro) return null;
    const saldo = pontosDo(box, id) - pontosDo(box, outro) + numero(h[2]!);
    return saldo === 0 ? "anulada" : saldo > 0 ? "ganhou" : "perdeu";
  }
  // Vencedor: "Vitória Time"
  const v = m.match(/^vit[oó]ria (.+)$/i);
  if (v) {
    const id = timePorNome(box, v[1]!);
    if (!id) return null;
    const outro = Object.keys(box.times).find((k) => k !== id);
    if (!outro) return null;
    return pontosDo(box, id) > pontosDo(box, outro) ? "ganhou" : "perdeu";
  }
  return null;
}

/**
 * Aposta simples ou múltipla da NBA. Qualquer perna perdida derruba a aposta; simples anulada é anulada.
 * Múltipla com perna anulada fica para você conferir (a casa recalcula a odd sem ela).
 */
export function liquidarApostaNBA(pernas: { fixture_id: number; mercado: string }[], boxPorJogo: Map<number, BoxscoreCompactoNBA>): ResultadoPernaNBA {
  const rs = pernas.map((p) => { const b = boxPorJogo.get(Number(p.fixture_id)); return b ? liquidarMercadoNBA(p.mercado, b) : null; });
  if (rs.includes("perdeu")) return "perdeu";
  if (rs.some((r) => r === null)) return null;
  if (pernas.length === 1) return rs[0] ?? null;
  return rs.every((r) => r === "ganhou") ? "ganhou" : null;
}
