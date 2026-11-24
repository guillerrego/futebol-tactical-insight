export type Resultado = { data: string; casa_id: number; casa: string; fora_id: number; fora: string; gols_casa: number; gols_fora: number };
export type Ultimos = {
  jogos: { data: string; adversario: string; mandante: boolean; gp: number; gc: number; r: "V" | "E" | "D" }[];
  v: number; e: number; d: number; golsPro: number; golsContra: number; over25: number; ambos: number;
};

/** Resume os últimos `n` jogos (mais recentes primeiro) de um time. */
export function resumoUltimos(rows: Resultado[], teamId: number, n = 7): Ultimos {
  const jogos = rows
    .filter((r) => r.casa_id === teamId || r.fora_id === teamId)
    .sort((a, b) => b.data.localeCompare(a.data))
    .slice(0, n)
    .map((r) => {
      const mandante = r.casa_id === teamId;
      const gp = mandante ? r.gols_casa : r.gols_fora;
      const gc = mandante ? r.gols_fora : r.gols_casa;
      return { data: r.data, adversario: mandante ? r.fora : r.casa, mandante, gp, gc, r: (gp > gc ? "V" : gp === gc ? "E" : "D") as "V" | "E" | "D" };
    });
  const pct = (k: number) => (jogos.length ? Math.round((k / jogos.length) * 100) : 0);
  return {
    jogos,
    v: jogos.filter((j) => j.r === "V").length,
    e: jogos.filter((j) => j.r === "E").length,
    d: jogos.filter((j) => j.r === "D").length,
    golsPro: jogos.reduce((s, j) => s + j.gp, 0),
    golsContra: jogos.reduce((s, j) => s + j.gc, 0),
    over25: pct(jogos.filter((j) => j.gp + j.gc > 2).length),
    ambos: pct(jogos.filter((j) => j.gp > 0 && j.gc > 0).length),
  };
}
