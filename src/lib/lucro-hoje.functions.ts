import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Aba "💰 Só o que dá lucro" (27/12/2026, pedido do usuário): os palpites de HOJE (que ainda não começaram) só das
 * seções que estão dando lucro no painel /desempenho (`painel-desempenho-v9`).
 * - Comprovadas: veredito "lucro" (30+ conferidos com ROI positivo);
 * - Promissoras: pouca amostra, mas 10+ conferidos e ROI positivo (no total e desde a versão nova).
 */
export type PernaLucro = { esporte: "futebol" | "nba"; jogo: string; hora: string; mercado: string; chance: number; odd?: number; evento99?: number; fixture?: number };
export type PalpiteLucro = { odd?: number; chance: number; pernas: PernaLucro[] };
export type SecaoLucro = { secao: string; esporte: string; nivel: "comprovada" | "promissora"; resolvidos: number; acertos: number; roi: number; palpites: PalpiteLucro[] };
export type LucroHoje = { secoes: SecaoLucro[]; atualizadoEm: string | null; aviso?: string };

type Linha = { secao: string; esporte: string; veredito: string; resolvidos: number; acertos: number; roi: number | null; nova?: { veredito: string; resolvidos: number; roi: number | null } };
type P = { esporte?: string; jogo: string; hora: string; mercado: string; chance: number; odd?: number | null; evento99?: number; fixture?: number };
type Mult = { odd: number; chance: number; pernas: P[]; tipo?: string };

const MIN_PROMISSORA = 10;

export async function lucroHojeInterno(hoje: string): Promise<LucroHoje> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const ler = async <T,>(chave: string) => (await supabaseAdmin.from("analises_futebol_cache").select("resposta").eq("chave", chave).maybeSingle()).data?.resposta as T | undefined;
  const { data: painel } = await supabaseAdmin.from("analises_futebol_cache").select("resposta, atualizado_em").eq("chave", "painel-desempenho-v9").maybeSingle();
  const linhas = ((painel?.resposta as { linhas?: Linha[] } | null)?.linhas ?? []).filter((l) => !l.secao.startsWith("📲"));
  if (!linhas.length) return { secoes: [], atualizadoEm: null, aviso: "O painel de lucro ainda não foi calculado. Abra \"📊 O que está dando lucro\" uma vez e volte aqui." };

  const agora = Date.now();
  const vivo = (p: P) => Date.parse(p.hora) > agora;
  const esp = (p: P, padrao: "futebol" | "nba"): "futebol" | "nba" => (p.esporte === "nba" ? "nba" : p.esporte === "futebol" ? "futebol" : padrao);
  const perna = (p: P, padrao: "futebol" | "nba" = "futebol"): PernaLucro => ({ esporte: esp(p, padrao), jogo: p.jogo, hora: p.hora, mercado: p.mercado, chance: p.chance,
    ...(p.odd && p.odd > 1 ? { odd: p.odd } : {}), ...(p.evento99 ? { evento99: p.evento99 } : {}), ...(p.fixture ? { fixture: p.fixture } : {}) });
  const simples = (ps: P[] | undefined, padrao: "futebol" | "nba" = "futebol"): PalpiteLucro[] => (ps ?? []).filter(vivo).map((p) => ({ ...(p.odd && p.odd > 1 ? { odd: p.odd } : {}), chance: p.chance, pernas: [perna(p, padrao)] }));
  const multiplas = (ms: (Mult | undefined)[]): PalpiteLucro[] => ms.filter((m): m is Mult => !!m && m.pernas.every(vivo)).map((m) => ({ odd: m.odd, chance: m.chance, pernas: m.pernas.map((p) => perna(p)) }));

  // Onde está a lista de hoje de cada seção.
  const fontes: Record<string, () => Promise<PalpiteLucro[]>> = {
    "Lista EV+ (futebol)|futebol": async () => {
      const { data } = await supabaseAdmin.from("analises_futebol_cache").select("resposta").like("chave", "ev-palpite:%").eq("resposta->>data", hoje).limit(200);
      return simples((data ?? []).map((r) => { const x = r.resposta as { casa: string; fora: string; hora: string; nome: string; prob: number; odd?: number; id?: number };
        return { jogo: `${x.casa} × ${x.fora}`, hora: x.hora, mercado: x.nome, chance: x.prob, odd: x.odd ?? null, ...(x.id ? { fixture: x.id } : {}) }; }));
    },
    "Palpites que se repetem|futebol": async () => simples((await ler<{ itens: (P & { lugares: number })[] }>(`rep:${hoje}`))?.itens.filter((x) => x.lugares >= 2)),
    "Palpites que se repetem · 3+ lugares|futebol": async () => simples((await ler<{ itens: (P & { lugares: number })[] }>(`rep:${hoje}`))?.itens.filter((x) => x.lugares >= 3)),
    "As 8 mais favoráveis dos panoramas|futebol": async () => simples((await ler<{ itens: P[] }>(`top8:futebol:${hoje}`))?.itens),
    "As 8 mais favoráveis dos panoramas|nba": async () => simples((await ler<{ itens: P[] }>(`top8:nba:${hoje}`))?.itens, "nba"),
    "Palpites da IA do dia (futebol)|futebol": async () => simples((await ler<{ palpites: P[] }>(`ia-dia:${hoje}`))?.palpites.filter((p) => p.esporte !== "nba")),
    "Palpites da IA do dia (NBA)|nba": async () => simples((await ler<{ palpites: P[] }>(`ia-dia:${hoje}`))?.palpites.filter((p) => p.esporte === "nba"), "nba"),
    "Certeiras do dia · simples|futebol": async () => multiplas(((await ler<{ palpites: Mult[] }>(`dia4:${hoje}`))?.palpites ?? []).filter((m) => m.tipo === "simples")),
    "Certeiras do dia · múltiplas|futebol": async () => multiplas(((await ler<{ palpites: Mult[] }>(`dia4:${hoje}`))?.palpites ?? []).filter((m) => m.tipo === "multipla")),
    "💰 Múltipla da esperança (3 de odd 1,75+)|ambos": async () => multiplas((await ler<{ multiplas: Mult[] }>(`mult3:${hoje}`))?.multiplas ?? []),
    "🚀 Múltipla odd 7,5+ (3 jogos)|ambos": async () => multiplas([(await ler<{ alta?: Mult }>(`mult3:${hoje}`))?.alta]),
    "📈 Múltipla odd 7,5+ só pelas odds|ambos": async () => multiplas([(await ler<{ altaOdds?: Mult }>(`mult3:${hoje}`))?.altaOdds]),
    "🪞 7,5+ com espelho (as duas apostas)|ambos": async () => { const m = await ler<{ alta?: Mult; espelho?: Mult }>(`mult3:${hoje}`); return m?.alta && m.espelho ? multiplas([m.alta, m.espelho]) : []; },
    "Melhores mercados do dia (futebol)|futebol": async () => simples((await ler<{ itens: P[] }>(`mm:${hoje}`))?.itens),
  };

  const nivel = (l: Linha): SecaoLucro["nivel"] | null => {
    if (l.roi === null || l.roi <= 0) return null;
    if (l.veredito === "lucro" && (!l.nova || l.nova.roi === null || l.nova.roi > 0)) return "comprovada";
    if (l.veredito === "pouca-amostra" && l.resolvidos >= MIN_PROMISSORA && (!l.nova || l.nova.roi === null || l.nova.roi > 0)) return "promissora";
    return null;
  };
  const secoes: SecaoLucro[] = [];
  for (const l of linhas) {
    const n = nivel(l), fonte = fontes[`${l.secao}|${l.esporte}`];
    if (!n || !fonte) continue;
    const palpites = await fonte().catch((e) => { console.error("Lucro hoje", l.secao, e); return []; });
    secoes.push({ secao: l.secao, esporte: l.esporte, nivel: n, resolvidos: l.resolvidos, acertos: l.acertos, roi: l.roi!, palpites });
  }
  secoes.sort((a, b) => (a.nivel === b.nivel ? b.roi - a.roi : a.nivel === "comprovada" ? -1 : 1));
  return { secoes, atualizadoEm: painel?.atualizado_em ?? null };
}

export const lucroHoje = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(() => lucroHojeInterno(new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })));
