import { TresCasas, useOddsVelvet } from "@/components/OddVelvet";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { historicoPanorama, historicoPanoramaNBA } from "@/lib/palpites-dia.functions";
import { linkEvento99 } from "@/lib/odds-99play";
import { tipoMercado } from "@/lib/mercados-dia";

const hora = (h: string) => new Date(h).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const tipoNBA = (m: string) => (/ · \d+\+ /.test(m) ? "Jogadores" : /^Vitória /.test(m) ? "Vencedor" : /^Handicap /.test(m) ? "Handicap" : /^.+: (Mais|Menos) de/i.test(m) ? "Pontos do time" : "Total do jogo");

/**
 * Panoramas já feitos na data (pedido do usuário): cada jogo com os palpites da IA, igual às estatísticas — tipo,
 * chance, odd, resultado e o botão da 99play — e um botão para abrir o panorama completo.
 */
export function PanoramasFeitos({ esporte, data, onAbrir }: { esporte: "futebol" | "nba"; data: string; onAbrir: (fixture: number) => void }) {
  const lerFut = useServerFn(historicoPanorama), lerNBA = useServerFn(historicoPanoramaNBA);
  const q = useQuery({ queryKey: ["panorama", "historico", esporte], queryFn: () => (esporte === "nba" ? lerNBA() : lerFut()), refetchInterval: 2 * 60_000, refetchOnWindowFocus: true });
  const itens = q.data?.dias.find((d) => d.data === data)?.itens ?? [];
  // 99play, Velvet e 1win lado a lado nos palpites que ainda não começaram (28/12/2026).
  const alt = useOddsVelvet(itens.filter((x) => !x.resultado).map((x) => ({ esporte, jogo: x.jogo, hora: x.hora, mercado: x.mercado, fixture: x.fixture })));
  if (!itens.length) return null;
  const jogos = [...itens.reduce((m, x) => m.set(x.fixture, [...(m.get(x.fixture) ?? []), x]), new Map<number, typeof itens>())]
    .sort((a, b) => Date.parse(a[1][0]!.hora) - Date.parse(b[1][0]!.hora) || a[1][0]!.jogo.localeCompare(b[1][0]!.jogo));
  return <section className="rounded-xl border border-border bg-card p-4" aria-label="Panoramas feitos">
    <h2 className="font-semibold text-foreground">Panoramas feitos nesta data ({jogos.length})</h2>
    <p className="text-xs text-muted-foreground">Os palpites que a IA deu em cada panorama feito antes do jogo, conferidos sozinhos depois.</p>
    <div className="mt-2 space-y-2">{jogos.map(([fx, xs]) => {
      const ok = xs.filter((x) => x.resultado === "ganhou").length, resolvidos = xs.filter((x) => x.resultado === "ganhou" || x.resultado === "perdeu").length;
      const ev = xs.find((x) => x.evento99)?.evento99;
      return <div key={fx} className="rounded-lg border border-border">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-2 py-1.5 text-sm">
          <strong className="text-foreground">{xs[0]!.jogo}</strong>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">{hora(xs[0]!.hora)} · {resolvidos ? `${ok}/${resolvidos} acertos` : "aguardando"}
            <a href={ev ? linkEvento99(ev) : "https://99play.io/sports"} target="_blank" rel="noreferrer" className="rounded border border-accent/60 px-1.5 py-0.5 font-semibold text-accent hover:bg-accent/10">99play ↗</a>
            <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={() => onAbrir(fx)}>Ver panorama</Button></span>
        </div>
        <ul className="divide-y divide-border">{xs.map((x) => <li key={x.mercado} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 text-sm">
          <p className="min-w-0 text-foreground"><strong>{x.mercado}</strong> <span className="text-[11px] text-muted-foreground">· {esporte === "nba" ? tipoNBA(x.mercado) : tipoMercado(x.mercado)}</span></p>
          <span className="flex items-center gap-2">{!x.resultado && alt({ esporte, jogo: x.jogo, mercado: x.mercado }) ? <TresCasas odd99={x.oddEstimada ? null : x.odd} velvet={alt({ esporte, jogo: x.jogo, mercado: x.mercado })} />
            : x.odd ? <span className="text-xs text-muted-foreground">odd {x.odd.toFixed(2).replace(".", ",")}{x.oddEstimada ? "*" : ""}</span> : null}<Prob prob={Math.round(x.chance)} />
            <span className={x.resultado === "ganhou" ? "font-semibold text-primary" : x.resultado === "perdeu" ? "font-semibold text-destructive" : "text-xs text-muted-foreground"}>{x.resultado === "ganhou" ? "✓" : x.resultado === "perdeu" ? "✗" : x.resultado === "anulada" ? "anulada" : "aguardando"}</span></span>
        </li>)}</ul>
      </div>;
    })}</div>
  </section>;
}
