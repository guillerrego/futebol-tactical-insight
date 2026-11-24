export const LIGAS: Record<string, { id: number; nome: string }> = {
  br_a: { id: 71, nome: "Brasileirão Série A" },
  br_b: { id: 72, nome: "Brasileirão Série B" },
  ucl: { id: 2, nome: "Champions League" },
  laliga: { id: 140, nome: "LaLiga" },
  bundes: { id: 78, nome: "Bundesliga" },
  premier: { id: 39, nome: "Premier League" },
  liberta: { id: 13, nome: "Libertadores" },
  sula: { id: 11, nome: "Sul-Americana" },
  seriea: { id: 135, nome: "Serie A (Itália)" },
  paulista: { id: 475, nome: "Paulistão A1" },
  copabr: { id: 73, nome: "Copa do Brasil" },
};

type Linha = { rank: number; points: number; goalsDiff: number; form: string | null; team: { name: string };
  all: { played: number; win: number; draw: number; lose: number; goals: { for: number; against: number } } };

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export async function estatisticas(liga: string, temporada: number, casa: string, fora: string) {
  const key = process.env["API_FOOTBALL_KEY"];
  const l = LIGAS[liga];
  if (!key || !l) return "";
  const res = await fetch(`https://v3.football.api-sports.io/standings?league=${l.id}&season=${temporada}`, {
    headers: { "x-apisports-key": key },
  });
  if (!res.ok) return "";
  const j = (await res.json()) as { response?: { league: { standings: Linha[][] } }[] };
  const linhas = (j.response?.[0]?.league.standings ?? []).flat();
  if (!linhas.length) return `Sem tabela disponível para ${l.nome} ${temporada}.`;
  const fmt = (x: Linha) =>
    `${x.rank}º ${x.team.name}: ${x.points} pts, ${x.all.played} J, ${x.all.win}V ${x.all.draw}E ${x.all.lose}D, gols ${x.all.goals.for}-${x.all.goals.against}, forma ${x.form ?? "-"}`;
  const achar = (t: string) => linhas.find((x) => norm(x.team.name).includes(norm(t)) || norm(t).includes(norm(x.team.name)));
  const partes = [casa, fora].map((t) => achar(t)).filter(Boolean).map((x) => fmt(x!));
  const top = linhas.slice(0, 5).map(fmt);
  return `Estatísticas reais (${l.nome} ${temporada}):\n${partes.join("\n") || "Times não encontrados na tabela."}\nTop 5: \n${top.join("\n")}`;
}
