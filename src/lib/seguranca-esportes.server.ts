import { dataNBAPermitida, chaveAcessoCLV } from "./seguranca-esportes";

/** Caller credentials only enable external refresh after verification; public reads stay cache-only. */
export async function podeAtualizarFonte(request: Request): Promise<boolean> {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return false;
  const token = header.slice(7);
  if (token.split(".").length !== 3) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.auth.getClaims(token);
  return !error && Boolean(data?.claims?.sub);
}

/** Only today's adjacent server-selected scoreboards may select an ESPN live summary. */
export async function jogosNBAReconhecidos(agora = Date.now()) {
  const { placarNBA } = await import("./nba-jogadores.server");
  const datas = [-1, 0, 1].map((n) => new Date(agora - 3 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10));
  return (await Promise.all(datas.map((d) => placarNBA(d)))).flat();
}
export async function eventoNBAReconhecido(eventoId: string) {
  if (!/^\d{1,15}$/.test(eventoId)) return null;
  const jogos = await jogosNBAReconhecidos();
  return jogos.find((j) => j.eventoId === eventoId) ?? null;
}

/** Player lookups use only upcoming scoreboard metadata, never caller-selected teams or seasons. */
export async function jogoJogadoresNBAReconhecido(eventoId: string) {
  const jogo = await eventoNBAReconhecido(eventoId);
  if (!jogo || jogo.iniciado || !Number.isFinite(Date.parse(jogo.hora)) || Date.parse(jogo.hora) <= Date.now()
    || !/^\d{1,6}$/.test(jogo.casaId) || !/^\d{1,6}$/.test(jogo.foraId) || jogo.casaId === jogo.foraId) return null;
  return jogo;
}

/** Rebuild date and kickoff from the provider; submitted metadata never controls later result reads. */
export async function validarPalpitesNBA<T extends { id: string; data: string; hora: string; jogo: string }>(palpites: T[]) {
  const { placarNBA } = await import("./nba-jogadores.server");
  const datas = [...new Set(palpites.map((p) => p.data).filter((d) => dataNBAPermitida(d)))];
  const jogos = (await Promise.all(datas.map((d) => placarNBA(d)))).flat();
  return palpites.flatMap((p) => {
    const j = jogos.find((x) => x.eventoId === p.id);
    if (!j || j.iniciado || Date.parse(j.hora) <= Date.now()) return [];
    return [{ ...p, data: new Date(Date.parse(j.hora) - 3 * 3600_000).toISOString().slice(0, 10), hora: j.hora, jogo: `${j.casa} × ${j.fora}` }];
  });
}

/** Access to closing snapshots is earned by an authenticated odds read, never by creating a bet. */
export async function autorizarFechamentos(userId: string, chaves: string[]) {
  if (!chaves.length) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: snapshots } = await supabaseAdmin.from("analises_futebol_cache").select("chave").in("chave", [...new Set(chaves)].slice(0, 300));
  if (snapshots?.length) await supabaseAdmin.from("analises_futebol_cache").upsert(snapshots.map((s) => ({ chave: chaveAcessoCLV(userId, s.chave), resposta: { autorizado: true } })), { ignoreDuplicates: true });
}
