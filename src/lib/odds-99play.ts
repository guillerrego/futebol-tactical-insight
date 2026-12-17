/** Odds lidas da 99play; não alteram recomendações nem apostas. Chaves de mercados usam {C} (mandante) e {F} (visitante). */
import { temValor } from "./ev-minimo";
export type Odd99 = { eventoId: number; casa: string; fora: string; um: number; empate: number; dois: number; mercados?: Record<string, number>;
  /** Mesmos mercados com a leitura rígida de escanteios/cartões/1º tempo — usada só nas "Odds acima de 2". */
  mercadosEstritos?: Record<string, number> };

/** Abre a partida na 99play, onde o mercado indicado na oportunidade pode ser selecionado. */
export const linkEvento99 = (eventoId: number) => `https://99play.io/sports?bt-path=%2Fupcoming#/event/${eventoId}`;

type OddApi = { label: string; typeId?: number; price: number; status?: number };
export type Evento99 = { id: number; competitors: { name: string }[]; markets: { name: string; odds: OddApi[] }[] };

const linha = (t: string) => t.match(/(Mais|Menos) de (\d+),5$/);
/**
 * Totais especiais do jogo inteiro, pelos nomes exatos dos mercados da 99play (conferidos na API em 06/12/2026):
 * "Total de escanteios", "Total cartões" e "1º tempo - total de gols". Nomes parecidos são outros mercados e ficam
 * de fora: "Mais/Menos Total de escanteios até 15:00?" (só os primeiros 15 minutos, linha 1,5), "{Time} - Total de
 * escanteios", "1º tempo - total de escanteios", "1º tempo - total cartões", pontos de cartão etc.
 */
export function tipoTotalEspecial(nome: string, _casa?: string, _fora?: string, _estrito = false): "1t" | "2t" | "esc" | "car" | null {
  const n = nome.replace(/\s+/g, " ").trim().toLowerCase();
  if (n === "total de escanteios") return "esc";
  if (n === "total cartões" || n === "total cartoes") return "car";
  if (n === "1º tempo - total de gols") return "1t";
  // "2º tempo - total de gols" (nome conferido na plataforma da casa em 16/12/2026).
  if (n === "2º tempo - total de gols") return "2t";
  return null;
}

/** "Total de gols par/ímpar", "Par/Ímpar" etc. (nome não conferido na API; aceita as formas comuns). Só jogo inteiro. */
export function ehParImpar(nome: string) {
  const n = nome.toLowerCase();
  return /par\s*\/\s*[íi]mpar|[íi]mpar\s*\/\s*par/.test(n) && !/tempo|escanteio|cart/.test(n);
}
/** Mercados que juntam o resultado com ambos marcam ou com o total de gols (jogo inteiro). Nome não conferido na API. */
export function combinacaoResultado(nome: string) {
  const n = nome.toLowerCase();
  return /(vencedor|resultado|1x2)/.test(n) && /(ambas|ambos|total|gols)/.test(n) && !/tempo|escanteio|cart|chance dupla|dupla/.test(n);
}
/** "Flamengo e Sim", "Empate & Mais de 2,5", "Flamengo/Mais de 2,5" → "Vitória {C} e ambos marcam", "Empate e Mais de 2.5 gols". */
export function lerCombinacao(label: string, casa: string, fora: string): string | null {
  const partes = label.split(/\s+(?:e|&|\+)\s+|\s*\/\s*/i).map((x) => x.trim());
  if (partes.length !== 2) return null;
  const [a, b] = partes as [string, string];
  const res = a === casa ? "Vitória {C}" : a === fora ? "Vitória {F}" : /^empate$/i.test(a) ? "Empate" : null;
  if (!res) return null;
  if (/^(sim|ambas marcam|ambos marcam)$/i.test(b)) return `${res} e ambos marcam`;
  const r = b.match(/^(Mais|Menos) de (\d+),5$/);
  return r ? `${res} e ${r[1]} de ${r[2]}.5 gols` : null;
}

/** Converte um jogo da 99play para os nomes de mercado usados no app. */
export function lerEvento99(e: Evento99): Odd99 | null {
  const casa = e.competitors?.[0]?.name, fora = e.competitors?.[1]?.name;
  if (!casa || !fora) return null;
  const m: Record<string, number> = {};
  const p = (k: string, v: number | undefined) => { if (v && v > 1) m[k] = v; };
  let um = 0, empate = 0, dois = 0;
  const especiais = new Set<string>();
  const leg: Record<string, number> = {}, est: Record<string, number> = {};
  for (const mk of e.markets ?? []) {
    const ok = (mk.odds ?? []).filter((o) => (o.status ?? 0) === 0);
    const por = (l: string) => ok.find((o) => o.label === l)?.price;
    // Nomes conferidos na API da 99play em 06/12/2026: o 1x2 se chama "Vencedor do encontro" e o total de gols
    // "Total de gols" (os nomes antigos continuam aceitos).
    if (mk.name === "Vencedor do encontro" || mk.name === "1x2") { um = por(casa) ?? 0; empate = por("Empate") ?? 0; dois = por(fora) ?? 0; p("Vitória {C}", um); p("Vitória {F}", dois); }
    else if (mk.name === "Chance dupla") { p("{C} ou empate", por(`${casa} ou empate`)); p("{F} ou empate", por(`Empate ou ${fora}`)); p("{C} ou {F} (sem empate)", por(`${casa} ou ${fora}`)); }
    else if (mk.name === "Total de gols" || mk.name === "Total") for (const o of ok) { const r = linha(o.label); if (r) p(`${r[1]} de ${r[2]}.5 gols`, o.price); }
    else if (mk.name === "Handicap") for (const o of ok) for (const [nome, tag] of [[casa, "{C}"], [fora, "{F}"]] as const) {
      const r = o.label.match(/^(.+) \(([+-]\d+),5\)$/);
      if (r && r[1] === nome) p(`Handicap ${tag} ${r[2]}.5`, o.price);
    }
    else if (mk.name === "Ambas equipes marcam") { p("Ambos marcam: sim", por("Sim")); p("Ambos marcam: não", por("Não")); }
    else if (tipoTotalEspecial(mk.name, casa, fora)) {
      const nomeEsp = (tipo: string, r: RegExpMatchArray) => (tipo === "1t" || tipo === "2t" ? `${tipo === "1t" ? "1º" : "2º"} tempo: ${r[1]} de ${r[2]}.5 gols` : `${tipo === "esc" ? "Escanteios" : "Cartões"}: ${r[1]} de ${r[2]}.5`);
      // Leitura padrão (como antes): todo mercado reconhecido entra.
      const tipo = tipoTotalEspecial(mk.name, casa, fora)!;
      for (const o of ok) { const r = linha(o.label); if (r && o.price > 1) leg[nomeEsp(tipo, r)] = o.price; }
      // Leitura rígida (só "Odds acima de 2"): primeiro mercado de cada tipo, sem sobrescrever, só linhas plausíveis
      // (cartões até 9,5, escanteios até 15,5, 1º tempo até 5,5).
      const tipoE = tipoTotalEspecial(mk.name, casa, fora, true);
      if (tipoE && !especiais.has(tipoE)) {
        // Total de escanteios do jogo inteiro fica entre ~6,5 e 15,5; linhas como 1,5 são de outro mercado
        // (por tempo, por período, de um time) que tem o mesmo jeito de escrever.
        const maxLinha = tipoE === "car" ? 9 : tipoE === "esc" ? 15 : tipoE === "2t" ? 6 : 5, minLinha = tipoE === "car" ? 2 : tipoE === "esc" ? 6 : 0;
        let algum = false;
        for (const o of ok) {
          const r = linha(o.label);
          if (!r || Number(r[2]) > maxLinha || Number(r[2]) < minLinha || !(o.price > 1)) continue;
          algum = true;
          est[nomeEsp(tipoE, r)] = o.price;
        }
        if (algum) especiais.add(tipoE);
      }
    }
    else if (ehParImpar(mk.name)) { p("Gols: par", ok.find((o) => /^par$/i.test(o.label.trim()))?.price); p("Gols: ímpar", ok.find((o) => /^[íi]mpar$/i.test(o.label.trim()))?.price); }
    else if (combinacaoResultado(mk.name)) for (const o of ok) { const k = lerCombinacao(o.label, casa, fora); if (k) p(k, o.price); }
    else for (const [nome, tag] of [[casa, "{C}"], [fora, "{F}"]] as const) {
      if (mk.name === `${nome} para marcar`) { p(`${tag} marca`, por("Sim")); p(`${tag} não marca`, por("Não")); }
      if (mk.name === `${nome} total`) {
        p(`${tag} marca 2+`, por("Mais de 1,5"));
        // Todas as linhas do total do time: "{C}: Mais de 1.5 gols".
        for (const o of ok) { const r = linha(o.label); if (r) p(`${tag}: ${r[1]} de ${r[2]}.5 gols`, o.price); }
      }
    }
  }
  return { eventoId: e.id, casa, fora, um, empate, dois, mercados: { ...m, ...leg }, mercadosEstritos: { ...m, ...est } };
}

const IGNORAR = new Set(["fc", "sc", "ac", "cf", "cd", "afc", "club", "clube", "de", "the", "sk", "fk", "as", "us", "ss"]);
const tokens = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !IGNORAR.has(t));
export function mesmoTime(a: string, b: string) {
  const ta = tokens(a), tb = tokens(b);
  return ta.some((x) => tb.some((y) => x === y || (x.length >= 5 && y.length >= 5 && (x.startsWith(y) || y.startsWith(x)))));
}
/** Palavras comuns a vários clubes: sozinhas não bastam para dizer que é o mesmo time. */
const FRACAS = new Set(["real", "atletico", "athletic", "sporting", "united", "city", "deportivo", "racing", "internacional", "inter", "nacional", "club", "santa", "san", "saint", "union", "dynamo", "dinamo", "olympique", "borussia", "rapid", "red", "bull", "town", "rovers", "wanderers", "albion", "hotspur", "atletica", "esporte", "sport", "clube", "futebol", "calcio", "cf", "fc"]);
/** Quanto dois nomes de time batem: palavra forte igual = 2, palavra fraca ou prefixo = 1. */
export function pontosTime(a: string, b: string): number {
  const ta = tokens(a), tb = tokens(b);
  const bate = (x: string, l: string[]) => l.includes(x) || (x.length >= 5 && l.some((y) => y.length >= 5 && (x.startsWith(y) || y.startsWith(x))));
  let pts = 0, forte = false;
  for (const x of ta) {
    if (tb.includes(x)) { pts += FRACAS.has(x) ? 1 : 2; if (!FRACAS.has(x)) forte = true; }
    else if (bate(x, tb)) { pts += 1; forte = true; }
  }
  const sobraA = ta.filter((x) => !bate(x, tb)), sobraB = tb.filter((y) => !bate(y, ta));
  // "Manchester City" × "Manchester United", "Real Madrid" × "Real Sociedad": a palavra que diferencia os dois não bate.
  if (sobraA.some((x) => FRACAS.has(x)) && sobraB.some((y) => FRACAS.has(y))) return 0;
  if (!forte && sobraA.some((x) => !FRACAS.has(x)) && sobraB.some((y) => !FRACAS.has(y))) return 0;
  return pts;
}
/**
 * O jogo da 99play com os mesmos dois times. Escolhe o de maior pontuação (palavras fortes valem mais que nomes
 * comuns como "Atlético" ou "Real"); empate entre dois jogos diferentes é tratado como dúvida: nenhuma odd, em vez da errada.
 */
export function oddsDoJogo<T extends { casa: string; fora: string }>(lista: T[], casa: string, fora: string) {
  return lista.find((o) => mesmoTime(o.casa, casa) && mesmoTime(o.fora, fora)) ?? null;
}
/** Versão por pontuação (usada só nas "Odds acima de 2", a pedido do usuário). */
export function oddsDoJogoPontuado<T extends { casa: string; fora: string }>(lista: T[], casa: string, fora: string) {
  const notas = lista.map((o) => ({ o, c: pontosTime(o.casa, casa), f: pontosTime(o.fora, fora) })).filter((x) => x.c >= 1 && x.f >= 1)
    .sort((a, b) => b.c + b.f - (a.c + a.f));
  if (!notas.length) return null;
  if (notas[1] && notas[1].c + notas[1].f === notas[0]!.c + notas[0]!.f) return null;
  return notas[0]!.o;
}

export type OportunidadeEV = { id: number; eventoId: number; jogo: string; resultado: string; prob: number; odd: number; ev: number;
  /** Chance ajustada antes da correção pelo histórico (é a que vai para o histórico, para a calibração medir o modelo). */
  probBruta?: number };
type JogoEV = { id: number; casa: string; fora: string; placar?: string | null; percent: { casa: number; empate: number; fora: number }; mercados?: { nome: string; prob: number }[]; principais?: { nome: string; prob: number }[] };
/** Só entram na lista resultados com probabilidade estimada a partir de 70%. */
export const PROB_MINIMA_EV = 70;
/** Peso da chance do app na mistura com a chance que a odd da casa indica. */
export const PESO_APP_EV = 0.6;
/** Diferença máxima (pontos) entre a chance do app e a da casa; acima disso o número do app é tratado como erro. */
export const DIFERENCA_MAXIMA_EV = 20;
/** Chance indicada pela odd, descontando a margem (~5%) da casa. */
export const chanceDaCasa = (odd: number) => 100 / odd / 1.05;
/** Mistura a chance do app com a da casa, reduzindo chances exageradas da fonte. */
export const chanceAjustada = (prob: number, odd: number) => Math.round(PESO_APP_EV * prob + (1 - PESO_APP_EV) * chanceDaCasa(odd));
/** EV+ = chance estimada × odd da 99play − 1 acima de zero, em todos os mercados com odd na 99play. */
export function oportunidadesEV(jogos: JogoEV[], lista: Odd99[], corrigir?: (prob: number) => number): OportunidadeEV[] {
  return candidatos99(jogos, lista, corrigir).filter((x) => x.prob >= PROB_MINIMA_EV && temValor(x.ev)).sort((a, b) => b.ev - a.ev);
}

/** Todos os mercados do app com odd na 99play, já com a chance ajustada pela odd da casa (sem cortes de chance ou EV). */
/** `corrigir`: correção da chance pelo histórico de acertos (calibração), aplicada depois da mistura com a casa. */
/** Odd da 99play de um mercado pelo nome usado no app ("Vitória Time", "Empate", "Time ou empate", "Mais de 2.5 gols"…). */
export function oddDoMercado99(o: Odd99, casa: string, fora: string, nome: string): number | undefined {
  if (nome === `Vitória ${casa}`) return o.um || undefined;
  if (nome === "Empate") return o.empate || undefined;
  if (nome === `Vitória ${fora}`) return o.dois || undefined;
  for (const [k, v] of Object.entries(o.mercados ?? {})) if (k.replaceAll("{C}", casa).replaceAll("{F}", fora) === nome && v > 1) return v;
  return undefined;
}

export function candidatos99(jogos: JogoEV[], lista: Odd99[], corrigir?: (prob: number) => number): OportunidadeEV[] {
  return jogos.flatMap((j) => {
    const o = j.placar ? null : oddsDoJogo(lista, j.casa, j.fora);
    if (!o) return [];
    const odd = (nome: string) => {
      for (const [k, v] of Object.entries(o.mercados ?? {})) if (k.replaceAll("{C}", j.casa).replaceAll("{F}", j.fora) === nome) return v;
      return 0;
    };
    const cands: [string, number, number][] = [[`Vitória ${j.casa}`, j.percent.casa, o.um], ["Empate", j.percent.empate, o.empate], [`Vitória ${j.fora}`, j.percent.fora, o.dois]];
    for (const m of [...(j.principais ?? []), ...(j.mercados ?? [])]) cands.push([m.nome, m.prob, odd(m.nome)]);
    const vistos = new Set<string>();
    return cands
      .filter(([nome, , od]) => od > 1 && !vistos.has(nome) && vistos.add(nome))
      .filter(([, prob, od]) => Math.abs(prob - chanceDaCasa(od)) <= DIFERENCA_MAXIMA_EV)
      .map(([resultado, p, od]) => {
        const probBruta = chanceAjustada(p, od);
        const prob = corrigir ? Math.round(corrigir(probBruta)) : probBruta;
        return { id: j.id, eventoId: o.eventoId, jogo: `${j.casa} × ${j.fora}`, resultado, prob, odd: od, ev: Math.round((prob / 100 * od - 1) * 100), probBruta };
      });
  });
}
