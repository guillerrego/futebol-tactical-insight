// Registra em Minhas apostas o bilhete da 99play mandado como foto ao robô do Telegram (16/12/2026).
import type { Json } from "@/integrations/supabase/types";
import type { ApostaLida, PernaLida } from "./bilhete";

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];
const hojeBRT = (d = 0) => new Date(Date.now() + d * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

/** A IA lê a imagem do bilhete. */
export async function lerImagemBilhete(imagem: Uint8Array, mediaType: string): Promise<ApostaLida[]> {
  const [{ configIA, modeloIA, opcoesIA }, { generateText }, { INSTRUCOES_BILHETE, lerBilhete }] = await Promise.all([import("./ai/config.server"), import("ai"), import("./bilhete")]);
  const config = configIA();
  if (!config) throw new Error("A IA não está configurada.");
  const r = await generateText({
    model: modeloIA(config), maxRetries: 1, maxOutputTokens: config.provedor === "gemini" ? 6000 : 2500,
    ...{ instructions: INSTRUCOES_BILHETE },
    messages: [{ role: "user", content: [{ type: "text", text: "Leia este bilhete da 99play." }, { type: "image", image: imagem, mediaType }] }],
    providerOptions: opcoesIA(config, { reasoningEffort: "low" }) as never,
  });
  return lerBilhete(r.text.trim());
}

type Achado = { fixture: number; jogo: string; casa: string; fora: string; mercado: string; prob: number };

/** Acha cada seleção no app (futebol pelas previsões, NBA pelo placar da ESPN) e devolve o mercado com os nomes do app. */
async function acharPernas(admin: Admin, pernas: PernaLida[]): Promise<(Achado | null)[]> {
  const [{ mesmoTime }, { mercadoComNomesDoApp }] = await Promise.all([import("./odds-99play"), import("./bilhete")]);
  const bate = (a: { casa: string; fora: string }, p: PernaLida) => (mesmoTime(a.casa, p.casa) && mesmoTime(a.fora, p.fora)) || (mesmoTime(a.casa, p.fora) && mesmoTime(a.fora, p.casa));
  const precisaFut = pernas.some((p) => p.esporte === "futebol"), precisaNba = pernas.some((p) => p.esporte === "nba");
  const { data: prev } = precisaFut ? await admin.from("previsoes").select("fixture_id, casa, fora, payload").gte("data", hojeBRT(-2)).lte("data", hojeBRT(3)) : { data: [] };
  const nba = precisaNba ? (await Promise.all([-1, 0, 1].map(async (d) => (await import("./nba.server")).carregarNBA(hojeBRT(d)).catch(() => [])))).flat() : [];
  return pernas.map((p) => {
    if (p.esporte === "futebol") {
      const r = (prev ?? []).find((x) => bate({ casa: x.casa, fora: x.fora }, p));
      if (!r) return null;
      const pay = r.payload as { percent?: { casa: number; empate: number; fora: number }; mercados?: { nome: string; prob: number }[]; mercadosTodos?: { nome: string; prob: number }[]; principais?: { nome: string; prob: number }[] } | null;
      const mercado = mercadoComNomesDoApp(p.mercado, mesmoTime(r.casa, p.casa) ? p : { casa: p.fora, fora: p.casa }, { casa: r.casa, fora: r.fora });
      const todos = [...(pay?.principais ?? []), ...(pay?.mercados ?? []), ...(pay?.mercadosTodos ?? []),
        ...(pay?.percent ? [{ nome: `Vitória ${r.casa}`, prob: pay.percent.casa }, { nome: "Empate", prob: pay.percent.empate }, { nome: `Vitória ${r.fora}`, prob: pay.percent.fora }] : [])];
      return { fixture: Number(r.fixture_id), jogo: `${r.casa} × ${r.fora}`, casa: r.casa, fora: r.fora, mercado, prob: todos.find((x) => x.nome === mercado)?.prob ?? 0 };
    }
    const j = nba.find((x) => bate({ casa: x.casa.nome, fora: x.fora.nome }, p));
    if (!j) return null;
    const mercado = mercadoComNomesDoApp(p.mercado, mesmoTime(j.casa.nome, p.casa) ? p : { casa: p.fora, fora: p.casa }, { casa: j.casa.nome, fora: j.fora.nome });
    return { fixture: Number(j.id), jogo: `${j.fora.nome} @ ${j.casa.nome}`, casa: j.casa.nome, fora: j.fora.nome, mercado, prob: 0 };
  });
}

/** Registra as apostas lidas para o dono do robô e devolve o texto da resposta no Telegram (HTML). */
export async function registrarBilhete(admin: Admin, apostas: ApostaLida[], userId: string): Promise<string> {
  const { UNIDADE_CENTAVOS, probMultipla } = await import("./apostas");
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const reais = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;
  const linhas: string[] = [];
  for (const a of apostas) {
    const achados = await acharPernas(admin, a.pernas);
    const pernas = a.pernas.map((p, i) => {
      const x = achados[i];
      return x ? { fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: x.prob, achou: true }
        : { fixture_id: p.esporte === "nba" ? 2 : 1, jogo: `${p.casa} × ${p.fora}`, mercado: p.mercado, probabilidade: 0, achou: false };
    });
    const odd = a.oddTotal ?? Math.round(a.pernas.reduce((t, p) => t * (p.odd ?? 1), 1) * 100) / 100;
    const valor = a.valor ?? UNIDADE_CENTAVOS / 100;
    const unidades = Math.round(valor / (UNIDADE_CENTAVOS / 100) * 10000) / 10000;
    if (!(odd > 1)) { linhas.push("⚠️ Não consegui ler a odd de uma aposta. Registre à mão em Minhas apostas."); continue; }
    const base = { user_id: userId, unidade_centavos: UNIDADE_CENTAVOS, unidades, odd, status: a.status };
    const reg = pernas.length === 1
      ? { ...base, fixture_id: pernas[0]!.fixture_id, jogo: pernas[0]!.jogo, mercado: pernas[0]!.mercado, probabilidade: pernas[0]!.probabilidade }
      : { ...base, fixture_id: pernas[0]!.fixture_id, jogo: `Múltipla · ${pernas.length} seleções`, mercado: pernas.map((p) => `${p.jogo}: ${p.mercado}`).join(" + ").slice(0, 300),
          probabilidade: probMultipla(pernas), pernas: pernas.map(({ achou: _a, ...p }) => p) as unknown as Json };
    const { error } = await admin.from("apostas").insert(reg as never);
    if (error) { linhas.push(`⚠️ Não consegui salvar uma aposta (${esc(error.message)}).`); continue; }
    const cab = pernas.length === 1 ? "✅ <b>Simples</b>" : `✅ <b>Múltipla · ${pernas.length} seleções</b>`;
    linhas.push(`${cab} · odd ${odd.toFixed(2).replace(".", ",")} · ${reais(valor)}${a.status !== "pendente" ? ` · ${a.status}` : ""}\n` +
      pernas.map((p) => `${p.achou ? "•" : "⚠️"} ${esc(p.jogo)}: <b>${esc(p.mercado)}</b>${p.achou ? "" : " (não achei o jogo no app: confira à mão)"}`).join("\n"));
  }
  return linhas.length ? `${linhas.join("\n\n")}\n\nAs apostas são conferidas sozinhas quando os jogos acabarem (Minhas apostas).` : "Não achei nenhuma aposta nessa imagem. Mande o print do bilhete da 99play.";
}
