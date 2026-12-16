/**
 * Odds da Velvet Spin (velvetspin.fun, sportsbook Altenar), só para comparar com a 99play (16/12/2026, pedido do usuário).
 * Não muda chance, EV, palpites nem históricos.
 *
 * Formato conferido na API em 16/12/2026: os times aparecem como "1" e "2" nos rótulos ("1", "Empate", "2";
 * "1 ou empate"; "1 (+1,5)") e nos nomes ("1 para marcar", "1 - Total de Gols", "1 Pontos Totais (incluindo
 * Prorrogação)"). `normalizarVelvet` troca pelos nomes dos times e deixa os mercados de futebol como os da 99play,
 * para reaproveitar `lerEvento99`.
 */
import { lerEvento99, mesmoTime, oddDoMercado99, pontosTime, type Evento99 } from "./odds-99play";

type OddV = { label: string; price: number | null; status?: number };
export type EventoVelvet = { id: number; name?: string; startDate?: string; competitors: { name: string }[]; markets: { name: string; odds: OddV[] }[] };

export const linkEventoVelvet = (_id: number) => "https://velvetspin.fun/sports";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** Troca "1"/"2" pelos nomes dos times e ajusta nomes de mercado de futebol para os da 99play. */
export function normalizarVelvet(e: EventoVelvet): Evento99 {
  const casa = e.competitors?.[0]?.name ?? "", fora = e.competitors?.[1]?.name ?? "";
  const time = (t: string) => (t === "1" ? casa : t === "2" ? fora : t);
  const rotulo = (l: string) => l.trim()
    .replace(/^([12])(?=$| )/, (_, t: string) => time(t))
    .replace(/ ou ([12])$/, (_, t: string) => ` ou ${time(t)}`)
    .replace(/ e (mais|menos) de /i, (_, x: string) => ` e ${cap(x)} de `)
    .replace(/ e (sim|não)$/i, (_, x: string) => ` e ${cap(x)}`);
  const nome = (n: string) => n.replace(/\s+/g, " ").trim()
    .replace(/^([12]) para marcar$/, (_, t: string) => `${time(t)} para marcar`)
    .replace(/^([12]) - Total de Gols$/i, (_, t: string) => `${time(t)} total`);
  return {
    id: e.id,
    competitors: [{ name: casa }, { name: fora }],
    markets: (e.markets ?? []).map((m) => ({ name: nome(m.name), odds: (m.odds ?? []).flatMap((o) => (o.price && o.price > 1 ? [{ label: rotulo(o.label), price: o.price, status: o.status ?? 0 }] : [])) })),
  };
}

const virg = (n: string) => n.replace(".", ",");

/**
 * Odd da Velvet para um mercado com o nome usado no app. `casa`/`fora` = nomes do app.
 * Futebol pela leitura da 99play; NBA: total ("Mais de 220.5 pontos", "Total do jogo: …"), pontos de time
 * ("Time: Mais de 110.5 pontos"), vencedor ("Vitória Time") e handicap ("Handicap Time -5.5").
 */
export function oddVelvet(e: EventoVelvet, esporte: "futebol" | "nba", casa: string, fora: string, mercado: string): number | undefined {
  const n = normalizarVelvet(e);
  if (esporte === "futebol") {
    const o = lerEvento99(n);
    return o ? oddDoMercado99(o, casa, fora, mercado) : undefined;
  }
  const lado = (t: string): 1 | 2 | null => (mesmoTime(t, casa) && !mesmoTime(t, fora) ? 1 : mesmoTime(t, fora) && !mesmoTime(t, casa) ? 2 : null);
  const achar = (teste: (nome: string) => boolean, label: string) => {
    for (const m of n.markets) if (teste(m.name)) { const o = m.odds.find((x) => x.label === label && (x.status ?? 0) === 0); if (o) return o.price; }
    return undefined;
  };
  const vNome = n.competitors[0]!.name, fNome = n.competitors[1]!.name;
  const jog = oddJogadorVelvet(e, mercado);
  if (jog !== null) return jog;
  let r = mercado.trim().match(/^(?:total do jogo:\s*)?(Mais|Menos) de (\d+(?:\.\d+)?) pontos$/i);
  if (r) return achar((x) => x.startsWith("Total (incluindo"), `${cap(r![1]!)} de ${virg(r![2]!)}`);
  r = mercado.trim().match(/^(.+?):\s*(Mais|Menos) de (\d+(?:\.\d+)?) pontos$/i);
  if (r) { const l = lado(r[1]!); return l ? achar((x) => x === `${l} Pontos Totais (incluindo Prorrogação)`, `${cap(r![2]!)} de ${virg(r![3]!)}`) : undefined; }
  r = mercado.trim().match(/^Vitória (.+)$/i);
  if (r) { const l = lado(r[1]!); return l ? achar((x) => /^Vencedor \(incluindo/.test(x), l === 1 ? vNome : fNome) : undefined; }
  r = mercado.trim().match(/^Handicap (.+?) ([+-]\d+(?:\.\d+)?)$/i);
  if (r) {
    const l = lado(r[1]!);
    if (!l) return undefined;
    const v = Number(r[2]);
    return achar((x) => /^Handicap \(incluindo/.test(x), `${l === 1 ? vNome : fNome} (${v > 0 ? "+" : ""}${virg(String(v))})`);
  }
  return undefined;
}

/** Jogo da Velvet com os mesmos times (pontuação por nome) e início até 3 h de diferença. Empate na nota = nenhum. */
export function acharJogoVelvet(lista: EventoVelvet[], casa: string, fora: string, hora?: string): EventoVelvet | null {
  const t = hora ? Date.parse(hora) : NaN;
  const notas = lista
    .filter((e) => !Number.isFinite(t) || !e.startDate || Math.abs(Date.parse(e.startDate) - t) <= 3 * 3600_000)
    .map((e) => ({ e, c: pontosTime(e.competitors?.[0]?.name ?? "", casa), f: pontosTime(e.competitors?.[1]?.name ?? "", fora) }))
    .filter((x) => x.c >= 1 && x.f >= 1)
    .sort((a, b) => b.c + b.f - (a.c + a.f));
  if (!notas.length) return null;
  if (notas[1] && notas[1].c + notas[1].f === notas[0]!.c + notas[0]!.f) return null;
  return notas[0]!.e;
}

/** Estatística do app → nome do mercado em escada ("N+") da Velvet e do mercado Mais de/Menos de. */
const ESTAT_VELVET: [RegExp, string, RegExp][] = [
  [/^pontos \+ rebotes \+ assist[eê]ncias$/i, "Pts-Reb-Ast (incluindo", /^Pontos ?- ?Rebotes ?- ?Assist[eê]ncias Mais de\/Menos de/i],
  [/^pontos \+ rebotes$/i, "Pts-Reb (incluindo", /^Pontos-Rebotes Mais de\/Menos de/i],
  [/^pontos \+ assist[eê]ncias$/i, "Pts-Ast (incluindo", /^Pontos-Assist[eê]ncias Mais de\/Menos de/i],
  [/^rebotes \+ assist[eê]ncias$/i, "Reb.-Ast (incluindo", /^Rebotes-Assist[eê]ncias Mais de\/Menos de/i],
  [/^pontos$/i, "Pontos (incluindo", /^Pontos Mais de\/Menos de/i],
  [/^rebotes$/i, "Rebotes (incluindo", /^Rebotes Mais de\/Menos de/i],
  [/^assist[eê]ncias$/i, "Assistências (incluindo", /^Assist[eê]ncias Mais de\/Menos de/i],
  [/^cestas de 3$/i, "3pt conseguidos (incluindo", /^3pt conseguidos Mais de\/Menos de/i],
];
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/** Mesmo jogador: nome igual sem acentos/pontuação, ou mesmo sobrenome e mesma inicial. */
export function mesmoJogador(a: string, b: string) {
  const x = semAcento(a), y = semAcento(b);
  if (x === y) return true;
  const px = x.split(" "), py = y.split(" ");
  const sx = px.filter((w) => !/^(jr|sr|ii|iii|iv)$/.test(w)), sy = py.filter((w) => !/^(jr|sr|ii|iii|iv)$/.test(w));
  return sx.length > 1 && sy.length > 1 && sx[sx.length - 1] === sy[sy.length - 1] && sx[0]![0] === sy[0]![0];
}

/**
 * Odd de mercado de jogador ("Nome · 25+ pontos" ou "Nome: 25+ pontos"). Rótulos da Velvet (16/12/2026):
 * "Shai Gilgeous-Alexander — Shai Gilgeous-Alexander (OKC) mais 24,5" (= 25 ou mais). Procura primeiro a escada,
 * depois o mercado Mais de/Menos de na mesma linha. null = não é mercado de jogador; undefined = não achou.
 */
export function oddJogadorVelvet(e: EventoVelvet, mercado: string): number | undefined | null {
  const r = mercado.trim().match(/^(.+?)\s*[·:]\s*(\d+)\+\s*(.+)$/);
  if (!r) return null;
  const linha = `${Number(r[2]) - 1},5`;
  const tipo = ESTAT_VELVET.find(([re]) => re.test(r[3]!.trim()));
  if (!tipo) return undefined;
  const [, escada, maisMenos] = tipo;
  for (const teste of [(nome: string) => nome.startsWith(escada), (nome: string) => maisMenos.test(nome)]) {
    for (const m of e.markets ?? []) {
      const nome = m.name.replace(/\s+/g, " ").trim();
      if (!teste(nome) || /quarto|tempo|parte/i.test(nome)) continue;
      for (const o of m.odds ?? []) {
        if (!o.price || o.price <= 1 || (o.status ?? 0) !== 0) continue;
        const l = o.label.match(/^(.+?) — .+? mais (\d+,\d)$/i);
        if (l && l[2] === linha && mesmoJogador(l[1]!, r[1]!)) return o.price;
      }
    }
  }
  return undefined;
}
