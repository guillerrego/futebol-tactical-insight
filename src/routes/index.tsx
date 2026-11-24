import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { JogosDoDia } from "@/components/JogosDoDia";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Craque IA — Análise tática de futebol com IA" },
      { name: "description", content: "Receba escalação, estratégia e ajustes táticos para qualquer jogo." },
      { property: "og:title", content: "Craque IA — Análise tática" },
      { property: "og:description", content: "Escalações e estratégias para partidas de futebol geradas por IA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const LIGAS = [
  ["br_a", "Brasileirão Série A"], ["br_b", "Brasileirão Série B"], ["ucl", "Champions League"],
  ["laliga", "LaLiga"], ["bundes", "Bundesliga"], ["premier", "Premier League"],
  ["liberta", "Libertadores"], ["sula", "Sul-Americana"], ["seriea", "Serie A (Itália)"],
  ["paulista", "Paulistão A1"], ["copabr", "Copa do Brasil"],
] as const;

function render(md: string) {
  return md.split("\n").map((line, i) => {
    const html = line
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/^#+\s*(.*)$/, "<strong class='heading'>$1</strong>")
      .replace(/^[-*]\s+/, "• ");
    return <p key={i} className="min-h-3" dangerouslySetInnerHTML={{ __html: html }} />;
  });
}

function Index() {
  const [casa, setCasa] = useState("");
  const [fora, setFora] = useState("");
  const [contexto, setContexto] = useState("");
  const [liga, setLiga] = useState("");
  const [temporada, setTemporada] = useState(2024);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const abort = useRef<AbortController | null>(null);

  async function analisar(e: React.FormEvent) {
    e.preventDefault();
    if (!casa.trim() || !fora.trim() || carregando) return;
    setTexto("");
    setCarregando(true);
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/palpite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ casa, fora, contexto, liga, temporada }),
        signal: abort.current.signal,
      });
      if (!res.ok || !res.body) {
        setTexto(`⚠️ ${await res.text()}`);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        setTexto((t) => t + dec.decode(value, { stream: true }));
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setTexto("⚠️ Erro de conexão.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <main className="pitch min-h-screen px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <header className="mb-10 text-center">
          <p className="font-display text-sm tracking-[0.3em] text-accent">CRAQUE IA</p>
          <h1 className="mt-3 font-display text-5xl uppercase leading-none text-foreground md:text-7xl">
            Monte seu<br />plano de jogo
          </h1>
          <p className="mt-4 text-muted-foreground">Informe seu time e o adversário: a IA sugere escalação e estratégia.</p>
        </header>

        <form onSubmit={analisar} className="scoreboard rounded-2xl border border-border bg-card p-6">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <input value={casa} onChange={(e) => setCasa(e.target.value)} placeholder="Seu time" className="field" />
            <span className="font-display text-3xl text-accent">×</span>
            <input value={fora} onChange={(e) => setFora(e.target.value)} placeholder="Adversário" className="field" />
          </div>
          <textarea
            value={contexto}
            onChange={(e) => setContexto(e.target.value)}
            placeholder="Contexto opcional: desfalques, mando, precisa do empate…"
            rows={2}
            className="field mt-3 w-full resize-none text-left"
          />
          <div className="mt-3 grid grid-cols-[1fr_auto] gap-3">
            <select value={liga} onChange={(e) => setLiga(e.target.value)} className="field text-left">
              <option value="">Sem estatísticas</option>
              {LIGAS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
            <select value={temporada} onChange={(e) => setTemporada(Number(e.target.value))} className="field">
              {[2024, 2023, 2022].map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={carregando || !casa.trim() || !fora.trim()} className="btn-kick flex-1">
              {carregando ? "Analisando…" : "Gerar plano tático"}
            </button>
            {carregando && (
              <button type="button" onClick={() => abort.current?.abort()} className="rounded-xl border border-border px-4 text-muted-foreground">
                Parar
              </button>
            )}
          </div>
        </form>

        {(texto || carregando) && (
          <article className="mt-6 rounded-2xl border border-border bg-card p-6 leading-relaxed text-card-foreground">
            {texto ? render(texto) : <p className="animate-pulse text-muted-foreground">Montando a prancheta…</p>}
          </article>
        )}
        <section className="mt-12">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="font-display text-3xl uppercase text-foreground">Jogos de hoje</h2>
            <Link to="/jogos" className="text-sm text-accent underline">Outras datas →</Link>
          </div>
          <JogosDoDia comData={false} />
        </section>
      </div>
    </main>
  );
}
