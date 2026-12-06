import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Prob } from "@/components/Prob";
import { BotaoCupom } from "@/components/BotaoCupom";
import { EntrarApostas, useContaApostas } from "@/components/ContaApostas";
import { oddsAltas } from "@/lib/palpites-dia.functions";
import { linkEvento99 } from "@/lib/odds-99play";

const hora = (h: string) => new Date(h).toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const odd = (n: number) => n.toFixed(2).replace(".", ",");

/** "Odds acima de 2,00": mercados com odd real da 99play ≥ 2 e a chance de bater pelo app, do melhor valor para o pior. */
export function OddsAltas({ esporte, data }: { esporte: "futebol" | "nba"; data: string }) {
  const [aberto, setAberto] = useState(false);
  const [soValor, setSoValor] = useState(true);
  const { userId } = useContaApostas();
  const ler = useServerFn(oddsAltas);
  const q = useQuery({ queryKey: ["odds-altas", data, userId], queryFn: () => ler({ data: { data } }), enabled: aberto && !!userId, refetchInterval: 5 * 60_000 });
  const lista = (q.data?.lista ?? []).filter((x) => x.esporte === esporte && (!soValor || x.ev > 0));
  return <section className="mb-6 rounded-xl border border-border bg-card p-4" aria-label="Odds acima de 2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold text-foreground">Odds acima de 2,00 · chance de bater</h2>
      {!aberto && <Button size="sm" onClick={() => setAberto(true)}>Procurar</Button>}
    </div>
    <p className="text-xs text-muted-foreground">Só mercados que as casas têm mais dificuldade de precificar (futebol: escanteios, gols no 1º tempo, gols de cada time, ambos marcam e handicap; NBA: pontos de cada time e linhas alternativas). Ficam de fora os mais apostados (vitória, empate, total de gols, linha principal da NBA), onde a odd quase não erra. Mercados da 99play com odd 2,00 ou mais e a chance de bater segundo o app (modelo + confronto direto + histórico de acertos, misturado com a chance da odd). Ordem: maior valor (EV) primeiro.</p>
    {!aberto ? null : !userId ? <div className="mt-2 space-y-2"><p className="text-sm text-muted-foreground">Entre na sua conta (usa as odds da 99play).</p><EntrarApostas /></div>
      : q.isLoading ? <p className="mt-2 animate-pulse text-sm text-muted-foreground">Procurando odds altas… pode levar até um minuto.</p>
      : q.isError ? <p className="mt-2 text-sm text-destructive">Não foi possível procurar agora. Tente de novo.</p>
      : <>
        <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={soValor} onChange={(e) => setSoValor(e.target.checked)} /> Só as que têm valor (EV+)</label>
        {lista.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{soValor ? "Nenhuma odd 2,00+ com valor agora. Desmarque \"Só as que têm valor\" para ver todas." : "Nenhuma odd 2,00+ encontrada nos jogos que ainda não começaram."}</p>
          : <ul className="mt-2 divide-y divide-border">{lista.map((x) => <li key={`${x.fixture}-${x.mercado}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0">
              <p className="text-foreground"><strong>{x.mercado}</strong> · odd <span className="font-semibold text-primary">{odd(x.odd)}</span></p>
              <p className="text-xs text-muted-foreground">{x.jogo} · {hora(x.hora)}{x.confronto ? ` · ${x.confronto}` : ""}</p>
              {x.jogo99 && <p className="text-[11px] text-muted-foreground">Odd lida na 99play em: {x.jogo99}</p>}
            </div>
            <span className="flex items-center gap-2">
              <span className="flex flex-col items-end"><Prob prob={Math.round(x.chance)} /><span className="text-[11px] text-muted-foreground">precisa de {Math.round(100 / x.odd)}%</span></span>
              <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${x.ev > 0 ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>{x.ev > 0 ? `EV +${x.ev}%` : "sem valor"}</span>
              {x.evento99 && <a href={linkEvento99(x.evento99)} target="_blank" rel="noreferrer" className="text-xs text-accent underline">99play ↗</a>}
              <BotaoCupom sel={{ fixture_id: x.fixture, jogo: x.jogo, mercado: x.mercado, probabilidade: Math.round(x.chance) }} />
            </span>
          </li>)}</ul>}
        <p className="mt-2 text-xs text-muted-foreground">Odd alta = chance de bater abaixo de 50%: vai errar mais do que acertar. "Precisa de X%" é o acerto mínimo para empatar com essa odd; só vale quando a chance do app passa disso. Atualiza a cada 5 minutos.</p>
      </>}
  </section>;
}
