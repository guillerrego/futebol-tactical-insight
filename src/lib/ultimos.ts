export type Resultado = { data: string; casa_id: number; casa: string; fora_id: number; fora: string; gols_casa: number; gols_fora: number };
export type Ultimos = {
  jogos: { data: string; adversario: string; mandante: boolean; gp: number; gc: number; r: "V" | "E" | "D" }[];
  v: number; e: number; d: number; golsPro: number; golsContra: number; over25: number; ambos: number;
  /** Gols por jogo nos últimos até 10 jogos, com peso maior nos mais recentes (0,85 por jogo para trás); usado na conta. */
  mediaPeso?: { pro: number; contra: number; jogos: number };
  /** Até 10 últimos jogos (mais recentes primeiro), para o gráfico de palitos (16/12/2026). */
  dez?: { data: string; adversario: string; mandante: boolean; gp: number; gc: number; r: "V" | "E" | "D" }[];
};

/** Jogos usados na média com peso e o fator de cada jogo para trás (o mais recente vale 1, o anterior 0,85…). */
export const JOGOS_MEDIA_PESO = 10;
export const FATOR_PESO = 0.85;

/** Média com peso dos gols feitos e sofridos (lista do mais recente para o mais antigo). */
export function mediaComPeso(jogos: { gp: number; gc: number }[]): { pro: number; contra: number; jogos: number } | undefined {
  const xs = jogos.slice(0, JOGOS_MEDIA_PESO);
  if (!xs.length) return undefined;
  let soma = 0, pro = 0, contra = 0;
  xs.forEach((j, i) => { const w = FATOR_PESO ** i; soma += w; pro += w * j.gp; contra += w * j.gc; });
  return { pro: Math.round(pro / soma * 100) / 100, contra: Math.round(contra / soma * 100) / 100, jogos: xs.length };
}

/** Resume os últimos `n` jogos (mais recentes primeiro) de um time. */
export function resumoUltimos(rows: Resultado[], teamId: number, n = 7): Ultimos {
  const todos = rows
    .filter((r) => r.casa_id === teamId || r.fora_id === teamId)
    .sort((a, b) => b.data.localeCompare(a.data))
    .slice(0, Math.max(n, JOGOS_MEDIA_PESO))
    .map((r) => {
      const mandante = r.casa_id === teamId;
      const gp = mandante ? r.gols_casa : r.gols_fora;
      const gc = mandante ? r.gols_fora : r.gols_casa;
      return { data: r.data, adversario: mandante ? r.fora : r.casa, mandante, gp, gc, r: (gp > gc ? "V" : gp === gc ? "E" : "D") as "V" | "E" | "D" };
    });
  const jogos = todos.slice(0, n);
  const peso = mediaComPeso(todos);
  const pct = (k: number) => (jogos.length ? Math.round((k / jogos.length) * 100) : 0);
  return {
    jogos,
    dez: todos,
    v: jogos.filter((j) => j.r === "V").length,
    e: jogos.filter((j) => j.r === "E").length,
    d: jogos.filter((j) => j.r === "D").length,
    golsPro: jogos.reduce((s, j) => s + j.gp, 0),
    golsContra: jogos.reduce((s, j) => s + j.gc, 0),
    over25: pct(jogos.filter((j) => j.gp + j.gc > 2).length),
    ambos: pct(jogos.filter((j) => j.gp > 0 && j.gc > 0).length),
    ...(peso ? { mediaPeso: peso } : {}),
  };
}
