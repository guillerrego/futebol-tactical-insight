import type React from "react";
import { useQuery } from "@tanstack/react-query";
import { pontuacaoTimesNBA } from "@/lib/nba.functions";
import { palitosEspeciaisFut, palitosFutebol, type JogoEspecialFut } from "@/lib/palitos-futebol";
/**
 * Gráfico de palitos dos últimos jogos de um jogador (16/12/2026, pedido do usuário): uma barra por jogo, do mais antigo
 * ao mais recente; verde quando bateu a linha do palpite (mais: valor ≥ linha; menos: valor < linha), vermelha quando
 * não bateu; tracejado na linha.
 */
const dia = (h: string) => new Date(h.length === 10 ? `${h}T12:00:00Z` : h).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** Ritmo do adversário daquele jogo (marca embaixo da barra): alto = rápido, baixo = lento. */
export type MarcaRitmo = "alto" | "médio" | "baixo";
const COR_RITMO: Record<MarcaRitmo, string> = { alto: "fill-orange-400", "médio": "fill-slate-400", baixo: "fill-sky-400" };
const NOME_RITMO: Record<MarcaRitmo, string> = { alto: "rápido", "médio": "médio", baixo: "lento" };
/** Defesa do adversário daquele jogo (pontos sofridos a cada 100 posses, por terço da liga). */
export type MarcaDefesa = "forte" | "média" | "fraca";
const COR_DEFESA: Record<MarcaDefesa, string> = { forte: "fill-violet-400", "média": "fill-slate-500", fraca: "fill-yellow-300" };

export function GraficoPalitos({ jogos, linha, rotulo, lado = "mais" }: { jogos: { valor: number; hora: string; ok?: boolean; texto?: string; adv?: string; marca?: MarcaRitmo; defesa?: MarcaDefesa }[]; linha?: number; rotulo?: string; lado?: "mais" | "menos" }) {
  if (!jogos.length) return null;
  // `ok` vindo de fora (futebol: resultado, ambos marcam…) vale mais que a comparação com a linha.
  const bateJogo = (j: { valor: number; ok?: boolean }) => (j.ok !== undefined ? j.ok : linha === undefined ? false : lado === "menos" ? j.valor < linha : j.valor >= linha);
  const bateu = jogos.filter(bateJogo).length;
  const larg = 14, esp = 4, alt = 44, topo = 10;
  // Pontos de time e total (100+) ficam todos perto da linha: a escala começa em 70% do menor valor para dar para ver a diferença.
  const ref = linha ?? 0;
  const minimo = ref >= 60 ? Math.floor(Math.min(ref, ...jogos.map((j) => j.valor)) * 0.85) : 0;
  const maximo = Math.max(ref * (minimo ? 1.08 : 1.25), ...jogos.map((j) => j.valor), 1);
  const y = (v: number) => topo + alt - ((v - minimo) / (maximo - minimo)) * alt;
  const w = jogos.length * (larg + esp) - esp;
  const comMarca = jogos.some((j) => j.marca), comDefesa = jogos.some((j) => j.defesa);
  const cor = bateu / jogos.length >= 0.7 ? "text-emerald-300" : bateu / jogos.length >= 0.5 ? "text-amber-200" : "text-red-300";
  return <figure className="mt-1 inline-flex items-end gap-2" aria-label={`Bateu em ${bateu} dos últimos ${jogos.length} jogos`}>
    <svg width={w} height={topo + alt + (comDefesa ? 15 : comMarca ? 9 : 2)} role="img" className="overflow-visible">
      <title>{`Últimos ${jogos.length} jogos (do mais antigo ao mais recente): ${jogos.map((j) => `${dia(j.hora)} ${j.texto ?? j.valor}`).join(", ")}`}</title>
      {jogos.map((j, i) => {
        const x = i * (larg + esp), ok = bateJogo(j), h = linha === undefined ? alt * 0.6 : Math.max(1.5, topo + alt - y(j.valor));
        return <g key={i}>
          <rect x={x} y={topo + alt - h} width={larg} height={h} rx={2} className={ok ? "fill-emerald-500/80" : "fill-red-500/70"}><title>{`${dia(j.hora)}: ${j.texto ?? j.valor}${j.adv ? ` contra ${j.adv}` : ""}${j.marca ? ` (ritmo ${NOME_RITMO[j.marca]}` : ""}${j.defesa ? `${j.marca ? ", " : " ("}defesa ${j.defesa})` : j.marca ? ")" : ""}`}</title></rect>
          {j.marca && <rect x={x} y={topo + alt + 3} width={larg} height={4} rx={1} className={COR_RITMO[j.marca]}><title>{`${j.adv ?? "Adversário"}: ritmo ${NOME_RITMO[j.marca]}`}</title></rect>}
          {j.defesa && <rect x={x} y={topo + alt + 9} width={larg} height={4} rx={1} className={COR_DEFESA[j.defesa]}><title>{`${j.adv ?? "Adversário"}: defesa ${j.defesa}`}</title></rect>}
          <text x={x + larg / 2} y={topo + alt - h - 2} textAnchor="middle" className="fill-muted-foreground" fontSize={j.texto && j.texto.length > 2 ? 7 : 8}>{j.texto ?? j.valor}</text>
        </g>;
      })}
      {linha !== undefined && <line x1={-2} x2={w + 2} y1={y(linha)} y2={y(linha)} strokeDasharray="3 2" className="stroke-foreground/70" strokeWidth={1} />}
    </svg>
    <figcaption className={`text-xs font-semibold ${cor}`}>{bateu} de {jogos.length}<span className="block text-[10px] font-normal text-muted-foreground">{rotulo ?? (linha !== undefined ? `bateu ${linha}+` : "bateu")}</span></figcaption>
  </figure>;
}

type PartidaNBA = { feitos: number; sofridos: number; hora: string; adversario?: string };
type TimeComHistorico = { nome: string; historico?: { partidas: PartidaNBA[] } | null };
type PerfilNBA = { ritmo?: MarcaRitmo; defesa?: MarcaDefesa };
const ultimos10 = (t: TimeComHistorico, total: boolean, perfil: (nome?: string) => PerfilNBA) =>
  (t.historico?.partidas ?? []).slice(0, 10).reverse().map((p) => {
    const { ritmo: marca, defesa } = perfil(p.adversario);
    return { valor: total ? p.feitos + p.sofridos : p.feitos, hora: p.hora, ...(p.adversario ? { adv: p.adversario } : {}), ...(marca ? { marca } : {}), ...(defesa ? { defesa } : {}) };
  });

/**
 * Ritmo (posses por jogo, ESPN) e defesa (pontos sofridos a cada 100 posses, por terço da liga) de cada time da NBA
 * pelo nome, da mesma leitura da aba Pontuação.
 */
function usePerfisNBA() {
  const q = useQuery({ queryKey: ["nba", "pontuacao-times"], queryFn: () => pontuacaoTimesNBA(), staleTime: 30 * 60_000 });
  const times = q.data ?? [];
  const def = (t: (typeof times)[number]) => (t.estilo && t.sofridos ? (t.sofridos / t.estilo.posses) * 100 : null);
  const todas = times.flatMap((t) => { const d = def(t); return d === null ? [] : [d]; }).sort((a, b) => a - b);
  return (nome?: string): PerfilNBA => {
    if (!nome) return {};
    const t = times.find((x) => x.nome === nome) ?? times.find((x) => nome.includes(x.nome) || x.nome.includes(nome) || x.sigla === nome);
    if (!t) return {};
    const d = def(t);
    const defesa: MarcaDefesa | undefined = d === null || todas.length < 6 ? undefined : d <= todas[Math.floor(todas.length / 3)]! ? "forte" : d >= todas[Math.floor(todas.length * 2 / 3)]! ? "fraca" : "média";
    return { ...(t.estilo?.ritmo ? { ritmo: t.estilo.ritmo } : {}), ...(defesa ? { defesa } : {}) };
  };
}

/** "Contra adversários de ritmo rápido (como Celtics): bateu 3 de 4" — os jogos contra quem joga no ritmo do adversário de hoje. */
function ContraRitmo({ jogos, linha, lado, adversario, perfil }: { jogos: { valor: number; marca?: MarcaRitmo; defesa?: MarcaDefesa }[]; linha: number; lado: "mais" | "menos"; adversario: string; perfil: PerfilNBA }) {
  const conta = (f: (j: (typeof jogos)[number]) => boolean) => { const xs = jogos.filter(f); return { n: xs.length, ok: xs.filter((j) => (lado === "menos" ? j.valor < linha : j.valor >= linha)).length }; };
  const linhaDe = (rotulo: React.ReactNode, c: { n: number; ok: number }) => <p className="text-[11px] text-muted-foreground">{rotulo}: {c.n ? <strong className="text-foreground">bateu {c.ok} de {c.n}</strong> : "nenhum jogo nos últimos 10"}</p>;
  const { ritmo, defesa } = perfil;
  if (!ritmo && !defesa) return null;
  return <div>
    {ritmo && linhaDe(<>Contra ritmo <strong className="text-foreground">{NOME_RITMO[ritmo]}</strong> (como {adversario})</>, conta((j) => j.marca === ritmo))}
    {defesa && linhaDe(<>Contra defesa <strong className="text-foreground">{defesa}</strong> (como {adversario})</>, conta((j) => j.defesa === defesa))}
    {ritmo && defesa && linhaDe(<>Contra ritmo {NOME_RITMO[ritmo]} <strong className="text-foreground">e</strong> defesa {defesa} ao mesmo tempo</>, conta((j) => j.marca === ritmo && j.defesa === defesa))}
  </div>;
}

/**
 * Palitos para linhas de pontos da NBA (16/12/2026, pedido do usuário): pontos do time ("Time: mais de 110.5 pontos")
 * = o que esse time marcou nos últimos 10 jogos; total do jogo ("Mais de 220.5 pontos") = total dos últimos 10 jogos
 * de cada um dos dois times.
 */
export function PalitosPontosNBA({ casa, fora, resultado, linha }: { casa: TimeComHistorico; fora: TimeComHistorico; resultado: string; linha: number }) {
  const perfil = usePerfisNBA();
  const lado = /menos/i.test(resultado) ? "menos" as const : "mais" as const;
  const legenda = <p className="text-[10px] text-muted-foreground">Embaixo de cada barra, o adversário daquele jogo · 1ª faixa = ritmo: <span className="text-orange-400">■ rápido</span> <span className="text-slate-400">■ médio</span> <span className="text-sky-400">■ lento</span> · 2ª faixa = defesa: <span className="text-violet-400">■ forte</span> <span className="text-slate-500">■ média</span> <span className="text-yellow-300">■ fraca</span></p>;
  const sinal = lado === "menos" ? "menos de" : "mais de";
  const pref = resultado.match(/^(.+?):\s*(mais|menos)/i)?.[1]?.trim();
  if (pref && !/^total do jogo$/i.test(pref)) {
    const t = [casa, fora].find((x) => x.nome === pref) ?? [casa, fora].find((x) => pref.includes(x.nome) || x.nome.includes(pref));
    if (!t) return null;
    const adv = t === casa ? fora : casa, jogos = ultimos10(t, false, perfil);
    return <div><GraficoPalitos jogos={jogos} linha={linha} lado={lado} rotulo={`${t.nome} fez ${sinal} ${String(linha).replace(".", ",")} nos últimos ${Math.min(10, t.historico?.partidas.length ?? 0)}`} />
      <ContraRitmo jogos={jogos} linha={linha} lado={lado} adversario={adv.nome} perfil={perfil(adv.nome)} />{jogos.some((j) => j.marca || j.defesa) && legenda}</div>;
  }
  const graficos = [fora, casa].map((t) => ({ t, adv: t === casa ? fora : casa, jogos: ultimos10(t, true, perfil) }));
  return <div><div className="flex flex-wrap gap-4">{graficos.map(({ t, adv, jogos }) => <div key={t.nome}><GraficoPalitos jogos={jogos} linha={linha} lado={lado}
    rotulo={`jogos do ${t.nome}: total ${sinal} ${String(linha).replace(".", ",")}`} />
    <ContraRitmo jogos={jogos} linha={linha} lado={lado} adversario={adv.nome} perfil={perfil(adv.nome)} /></div>)}</div>
    {graficos.some((g) => g.jogos.some((j) => j.marca || j.defesa)) && legenda}</div>;
}

/** Palitos de um mercado de futebol: um gráfico por time envolvido (últimos 10 jogos de cada). */
export function PalitosFutebol({ mercado, casa, fora, ultimosCasa, ultimosFora, especiais }: { mercado: string; casa: string; fora: string; ultimosCasa?: import("@/lib/ultimos").Ultimos; ultimosFora?: import("@/lib/ultimos").Ultimos;
  /** 1º/2º tempo, escanteios e cartões dos últimos jogos de cada time (`palitosEspeciais`). */
  especiais?: { casa: JogoEspecialFut[]; fora: JogoEspecialFut[] } }) {
  const esp = palitosEspeciaisFut(mercado, casa, fora, especiais);
  const gs = esp.length ? esp : palitosFutebol(mercado, casa, fora, ultimosCasa, ultimosFora);
  if (!gs.length) return null;
  return <div className="flex flex-wrap gap-4">{gs.map((g) => <GraficoPalitos key={g.time} jogos={g.jogos} {...(g.linha !== undefined ? { linha: g.linha } : {})} lado={/Menos/.test(mercado) ? "menos" : "mais"} rotulo={g.titulo} />)}</div>;
}

/**
 * Ritmo de jogo (posses por jogo na temporada, ESPN) dos dois times embaixo dos gráficos de pontos da NBA
 * (16/12/2026, pedido do usuário), com o ritmo esperado do jogo = casa × fora ÷ média da liga (a mesma conta da calculadora).
 */
export function RitmoNBA({ casa, fora }: { casa: string; fora: string }) {
  const q = useQuery({ queryKey: ["nba", "pontuacao-times"], queryFn: () => pontuacaoTimesNBA(), staleTime: 30 * 60_000 });
  const times = q.data ?? [];
  const achar = (n: string) => times.find((t) => t.nome === n) ?? times.find((t) => n.includes(t.nome) || t.nome.includes(n));
  const c = achar(casa)?.estilo, f = achar(fora)?.estilo;
  const comEstilo = times.flatMap((t) => (t.estilo ? [t.estilo.posses] : []));
  if (!c || !f || !comEstilo.length) return null;
  const media = comEstilo.reduce((s, x) => s + x, 0) / comEstilo.length;
  const jogo = (c.posses * f.posses) / media;
  const ord = [...comEstilo].sort((a, b) => a - b);
  const nivelJogo = jogo >= ord[Math.floor(ord.length * 2 / 3)]! ? "rápido" : jogo <= ord[Math.floor(ord.length / 3)]! ? "lento" : "médio";
  const n1 = (x: number) => x.toFixed(1).replace(".", ",");
  const palavra = (v: string) => (v === "alto" ? "rápido" : v === "baixo" ? "lento" : "médio");
  const cor = nivelJogo === "rápido" ? "text-emerald-300" : nivelJogo === "lento" ? "text-sky-300" : "text-foreground";
  return <p className="mt-1 text-[11px] text-muted-foreground" title="Posses de bola por jogo na temporada. Jogo rápido = mais posses = mais chances de pontos.">
    ⏱️ Ritmo: {fora} {n1(f.posses)} ({palavra(f.ritmo)}) × {casa} {n1(c.posses)} ({palavra(c.ritmo)}) · jogo esperado <strong className={cor}>~{n1(jogo)} posses ({nivelJogo})</strong> · média da liga {n1(media)}
  </p>;
}
