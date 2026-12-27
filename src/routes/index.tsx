import { TresMultiplas } from "@/components/TresMultiplas";
import { createFileRoute, Link } from "@tanstack/react-router";
import { JogosDoDia } from "@/components/JogosDoDia";
import { ConteudoNBA } from "@/components/NBA";
import { CupomFlutuante } from "@/components/CupomFlutuante";
import { PalpitesDoDia } from "@/components/PalpitesDoDia";
import { PanoramaPartida } from "@/components/PanoramaPartida";
import { Top8Panoramas } from "@/components/Top8Panoramas";
import { PanoramaNBAComData } from "@/components/PanoramaNBA";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { BancaResumo } from "@/components/ControleBanca";

type Aba = "futebol" | "nba" | "dia" | "multiplas";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { aba?: Aba; data?: string; sub?: "panorama" | "panorama-nba" } => (s["aba"] === "nba" ? { aba: "nba" }
    : s["aba"] === "multiplas" ? { aba: "multiplas" }
    : s["aba"] === "dia" ? { aba: "dia", ...(typeof s["data"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s["data"]) ? { data: s["data"] } : {}), ...(s["sub"] === "panorama" ? { sub: "panorama" as const } : s["sub"] === "panorama-nba" ? { sub: "panorama-nba" as const } : {}) } : {}),
  head: () => ({
    meta: [
      { title: "Craque IA — Melhores mercados dos jogos de hoje" },
      { name: "description", content: "Probabilidades e os melhores mercados de cada jogo do dia, no futebol e na NBA, com base em estatísticas." },
      { property: "og:title", content: "Craque IA — Jogos de hoje" },
      { property: "og:description", content: "Futebol e NBA: os melhores mercados de cada jogo, com base em estatísticas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const { aba = "futebol", data, sub } = Route.useSearch();
  const { userId, carregando } = useContaApostas();
  const navegar = Route.useNavigate();
  const abas: [Aba, string][] = [["futebol", "⚽ Futebol"], ["nba", "🏀 NBA"], ["dia", "🎯 Certeiras e 🧠 Panorama"], ["multiplas", "💰 Múltipla da esperança"]];
  return (
    <main className="pitch min-h-screen px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 text-center">
          <p className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</p>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-7xl">Jogos de hoje</h1>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Link to="/telegram" className="inline-block rounded-md bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground hover:opacity-90">📲 Melhores do dia (Telegram) →</Link>
            <Link to="/lucro" className="inline-block rounded-md border border-primary/50 bg-primary/10 px-3 py-1 text-sm font-semibold text-primary hover:bg-primary/20">💰 Só o que dá lucro →</Link>
            <Link to="/desempenho" className="inline-block rounded-md border border-primary/50 px-3 py-1 text-sm font-semibold text-primary hover:bg-primary/10">📊 O que está dando lucro →</Link>
          </div>
        </header>
        <div className="mx-auto max-w-2xl"><BancaResumo /></div>
        <div className="mx-auto mb-8 grid max-w-3xl grid-cols-5 gap-1 rounded-xl border border-border bg-card p-1">
          <div role="tablist" aria-label="Esporte" className="col-span-4 grid grid-cols-4 gap-1">
            {abas.map(([valor, nome]) => (
              <button key={valor} type="button" role="tab" aria-selected={aba === valor}
                onClick={() => void navegar({ search: valor === "futebol" ? {} : { aba: valor }, replace: true })}
                className={`rounded-lg px-2 py-3 font-display text-base uppercase sm:text-lg transition-colors ${aba === valor ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {nome}
              </button>
            ))}
          </div>
          <a href="https://99play.io/sports" target="_blank" rel="noreferrer" aria-label="Abrir a 99play"
            className="flex items-center justify-center rounded-lg px-2 py-3 text-center font-display text-base uppercase text-muted-foreground transition-colors hover:text-foreground sm:text-lg">
            🎰 99play ↗
          </a>
        </div>
        {aba === "futebol" ? (
          <section role="tabpanel" aria-label="Futebol">
            <p className="mb-2 text-center text-muted-foreground">Probabilidades e os melhores mercados de cada jogo, com base nas estatísticas.</p>
            <p className="mb-4 text-center text-sm">
              <Link to="/acertos" className="text-accent underline">Histórico dos palpites →</Link>
            </p>
            <JogosDoDia />
          </section>
        ) : aba === "multiplas" ? (
          <section role="tabpanel" aria-label="Múltipla da esperança">
            <TresMultiplas />
          </section>
        ) : aba === "dia" ? (
          <section role="tabpanel" aria-label="Certeiras do dia e Panorama da partida">
            {/* Certeiras do dia e Panorama da partida (IA) juntos num botão só (pedido do usuário em 13/12/2026). */}
            <div role="tablist" aria-label="Certeiras ou Panorama" className="mx-auto mb-6 grid max-w-xl grid-cols-3 gap-1 rounded-xl border border-border bg-card p-1">
              {([[undefined, "🎯 Certeiras do dia"], ["panorama", "🧠 Panorama ⚽ Futebol"], ["panorama-nba", "🧠 Panorama 🏀 NBA"]] as const).map(([v, nome]) => (
                <button key={nome} type="button" role="tab" aria-selected={sub === v}
                  onClick={() => void navegar({ search: { aba: "dia", ...(data ? { data } : {}), ...(v ? { sub: v } : {}) }, replace: true })}
                  className={`rounded-lg px-2 py-2 text-sm font-semibold transition-colors ${sub === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{nome}</button>
              ))}
            </div>
            {sub === "panorama" ? <>
              <p className="mb-4 text-center text-sm text-muted-foreground">Escolha um jogo de futebol e a IA cruza todos os dados dele para mostrar o que pode acontecer. <Link to="/panorama-estatisticas" className="text-accent underline">📊 Estatísticas →</Link></p>
              {carregando ? <p className="text-center text-muted-foreground">Conferindo sua conta…</p>
                : !userId ? <div className="mx-auto max-w-md space-y-3"><p className="text-center text-sm text-muted-foreground">Entre na sua conta para usar o panorama (ele usa crédito de IA).</p><EntrarApostas /></div>
                : <><PanoramaPartida /><Top8Panoramas esporte="futebol" /></>}
            </> : sub === "panorama-nba" ? <>
              <p className="mb-4 text-center text-sm text-muted-foreground">Escolha um jogo da NBA e a IA cruza todos os dados dele. <Link to="/panorama-estatisticas" search={{ esporte: "nba" }} className="text-accent underline">📊 Estatísticas →</Link></p>
              <PanoramaNBAComData />
            </> : <PalpitesDoDia key={data ?? "hoje"} dataInicial={data} />}
          </section>
        ) : (
          <section role="tabpanel" aria-label="NBA">
            <ConteudoNBA inicio />
          </section>
        )}
      </div>
      {aba === "dia" ? <CupomFlutuante origem="dia" /> : aba === "multiplas" ? <CupomFlutuante /> : <CupomFlutuante esporte={aba === "nba" ? "nba" : "futebol"} />}
    </main>
  );
}
