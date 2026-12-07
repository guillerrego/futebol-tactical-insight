import { Fragment, useState, type ReactNode } from "react";
import { Prob } from "@/components/Prob";

/**
 * Tabela simples de palpites do app (pedido do usuário): uma linha por palpite, colunas fixas
 * Palpite · Chance · Odd · EV. O resto (médias, forma, estatísticas usadas) fica em "detalhes ▸", fechado.
 */
export type LinhaPalpite = {
  chave: string;
  palpite: ReactNode;
  /** Jogo e horário, em letra pequena embaixo do palpite. */
  sub?: ReactNode;
  chance: number;
  odd?: number | null;
  /** Odd estimada pela chance (a casa não mostra a odd para o app). */
  oddEstimada?: boolean;
  /** Texto no lugar da odd (ex.: "≥ 1,35" para jogadores, que não têm odd da casa). */
  oddTexto?: string;
  /** EV em %; se faltar e houver odd real, é calculado pela chance × odd. */
  ev?: number | null;
  /** Selo de resultado (✓ bateu / ✗ perdeu) ou outro aviso curto. */
  selo?: ReactNode;
  acoes?: ReactNode;
  detalhes?: ReactNode;
};

const fmtOdd = (n: number) => n.toFixed(2).replace(".", ",");

export function TabelaPalpites({ linhas, semOdd = false, rotuloPalpite = "Palpite" }: { linhas: LinhaPalpite[]; semOdd?: boolean; rotuloPalpite?: string }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const temAcoes = linhas.some((l) => l.acoes);
  const colunas = 2 + (semOdd ? 0 : 2) + (temAcoes ? 1 : 0);
  return <div className="mt-2 overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
        <tr className="border-b border-border">
          <th className="py-1.5 pr-2 font-medium">{rotuloPalpite}</th>
          <th className="px-2 text-right font-medium">Chance</th>
          {!semOdd && <th className="px-2 text-right font-medium">Odd</th>}
          {!semOdd && <th className="px-2 text-right font-medium">EV</th>}
          {temAcoes && <th className="pl-2" />}
        </tr>
      </thead>
      <tbody>{linhas.map((l) => {
        const ev = l.ev ?? (!l.oddEstimada && l.odd && l.odd > 1 ? Math.round((l.chance / 100 * l.odd - 1) * 1000) / 10 : null);
        const abre = aberto === l.chave;
        return <Fragment key={l.chave}>
          <tr className="border-b border-border/60 align-top">
            <td className="py-2 pr-2">
              <div className="font-semibold text-foreground">{l.palpite}{l.selo && <span className="ml-1.5 inline-block">{l.selo}</span>}</div>
              {l.sub && <div className="text-[11px] text-muted-foreground">{l.sub}</div>}
              {l.detalhes && <button type="button" onClick={() => setAberto(abre ? null : l.chave)} className="mt-0.5 text-[11px] text-accent underline" aria-expanded={abre}>{abre ? "fechar detalhes ▾" : "detalhes ▸"}</button>}
            </td>
            <td className="whitespace-nowrap px-2 py-2 text-right"><Prob prob={Math.round(l.chance * 10) / 10} /></td>
            {!semOdd && <td className="whitespace-nowrap px-2 py-2 text-right font-semibold text-foreground">{l.oddTexto ?? (l.odd && l.odd > 1 ? `${l.oddEstimada ? "~" : ""}${fmtOdd(l.odd)}` : "—")}</td>}
            {!semOdd && <td className={`whitespace-nowrap px-2 py-2 text-right text-xs font-semibold ${ev === null ? "text-muted-foreground" : ev > 0 ? "text-primary" : "text-muted-foreground"}`}>{ev === null ? "—" : `${ev > 0 ? "+" : ""}${String(ev).replace(".", ",")}%`}</td>}
            {temAcoes && <td className="py-2 pl-2 text-right"><div className="flex justify-end gap-1.5">{l.acoes}</div></td>}
          </tr>
          {abre && l.detalhes && <tr className="border-b border-border/60"><td colSpan={colunas} className="pb-2 text-xs text-muted-foreground">{l.detalhes}</td></tr>}
        </Fragment>;
      })}</tbody>
    </table>
    {linhas.some((l) => l.oddTexto?.startsWith("≥")) && <p className="mt-1 text-[11px] text-muted-foreground">≥ = odd mínima para valer a pena (a casa não mostra odd de jogador para o app).</p>}
    {linhas.some((l) => l.oddEstimada) && <p className="mt-1 text-[11px] text-muted-foreground">~ = odd estimada pela chance (confira a odd real na casa).</p>}
  </div>;
}
