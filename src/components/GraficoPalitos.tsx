/**
 * Gráfico de palitos dos últimos jogos de um jogador (16/12/2026, pedido do usuário): uma barra por jogo, do mais antigo
 * ao mais recente; verde quando bateu a linha do palpite (valor ≥ linha), vermelha quando não bateu; tracejado na linha.
 */
const dia = (h: string) => new Date(h).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

export function GraficoPalitos({ jogos, linha, rotulo }: { jogos: { valor: number; hora: string }[]; linha: number; rotulo?: string }) {
  if (!jogos.length) return null;
  const bateu = jogos.filter((j) => j.valor >= linha).length;
  const larg = 14, esp = 4, alt = 44, topo = 10;
  const maximo = Math.max(linha * 1.25, ...jogos.map((j) => j.valor), 1);
  const y = (v: number) => topo + alt - (v / maximo) * alt;
  const w = jogos.length * (larg + esp) - esp;
  const cor = bateu / jogos.length >= 0.7 ? "text-emerald-300" : bateu / jogos.length >= 0.5 ? "text-amber-200" : "text-red-300";
  return <figure className="mt-1 inline-flex items-end gap-2" aria-label={`Bateu ${linha}+ em ${bateu} dos últimos ${jogos.length} jogos`}>
    <svg width={w} height={topo + alt + 2} role="img" className="overflow-visible">
      <title>{`Últimos ${jogos.length} jogos (do mais antigo ao mais recente): ${jogos.map((j) => `${dia(j.hora)} ${j.valor}`).join(", ")}`}</title>
      {jogos.map((j, i) => {
        const x = i * (larg + esp), ok = j.valor >= linha, h = Math.max(1.5, topo + alt - y(j.valor));
        return <g key={i}>
          <rect x={x} y={topo + alt - h} width={larg} height={h} rx={2} className={ok ? "fill-emerald-500/80" : "fill-red-500/70"}><title>{`${dia(j.hora)}: ${j.valor}`}</title></rect>
          <text x={x + larg / 2} y={topo + alt - h - 2} textAnchor="middle" className="fill-muted-foreground" fontSize={8}>{j.valor}</text>
        </g>;
      })}
      <line x1={-2} x2={w + 2} y1={y(linha)} y2={y(linha)} strokeDasharray="3 2" className="stroke-foreground/70" strokeWidth={1} />
    </svg>
    <figcaption className={`text-xs font-semibold ${cor}`}>{bateu} de {jogos.length}<span className="block text-[10px] font-normal text-muted-foreground">{rotulo ?? `bateu ${linha}+`}</span></figcaption>
  </figure>;
}
