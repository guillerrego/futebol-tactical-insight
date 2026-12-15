// Ritmo das consultas à API-Football (pedido do usuário em 14/12/2026: a atualização de hora em hora batia no limite
// por minuto do plano). Todas as consultas passam por aqui:
// - lê nos cabeçalhos da resposta o limite por minuto (`x-ratelimit-limit`) e quantas restam (`x-ratelimit-remaining`)
//   e espaça o início das consultas para caber no limite;
// - quando restam 0–1 ou a API responde "limite por minuto", pausa todas as consultas até o minuto virar;
// - em modo paciente (tarefas automáticas, `comPaciencia`), espera a pausa e tenta de novo; quando é alguém abrindo o
//   app, não espera mais que alguns segundos: a consulta falha e o app mostra os dados guardados.
// O estado vale por instância do worker (consultas de outras instâncias ainda podem disputar o limite; a pausa
// depois de um "limite por minuto" cobre esse caso).

const estado = { limite: 0, proxima: 0, pausaAte: 0 };
let pacientes = 0;
let inicioPaciencia = 0;
/** Tempo máximo de espera somado numa tarefa automática (a chamada do agendador tem 5 minutos). */
const ORCAMENTO_PACIENTE_MS = 200_000;
/** Quem está com o app aberto espera no máximo isso pela vez. */
const ESPERA_MAX_INTERATIVA_MS = 4_000;
const MARGEM = 1.1;

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, Math.max(0, ms)));

export class LimitePorMinuto extends Error {
  constructor() { super("Limite de consultas por minuto da API-Football atingido. Tente de novo em instantes."); this.name = "LimitePorMinuto"; }
}

/** Roda `fn` em modo paciente: consultas esperam o limite por minuto liberar em vez de falhar. */
export async function comPaciencia<T>(fn: () => Promise<T>): Promise<T> {
  if (pacientes++ === 0) inicioPaciencia = Date.now();
  try { return await fn(); } finally { pacientes--; }
}

const paciente = () => pacientes > 0 && Date.now() - inicioPaciencia < ORCAMENTO_PACIENTE_MS;

/** Espera a vez desta consulta (pausa do limite e espaçamento pelo limite por minuto). */
async function esperarVez() {
  const agora = Date.now();
  const intervalo = estado.limite > 0 ? (60_000 / estado.limite) * MARGEM : 0;
  const minha = Math.max(agora, estado.proxima, estado.pausaAte);
  const espera = minha - agora;
  if (espera > ESPERA_MAX_INTERATIVA_MS && !paciente()) throw new LimitePorMinuto();
  estado.proxima = minha + intervalo;
  if (espera > 0) await dormir(espera);
}

function pausar() { estado.pausaAte = Math.max(estado.pausaAte, Date.now() + 61_000); }

function lerCabecalhos(r: Response) {
  const limite = Number(r.headers.get("x-ratelimit-limit"));
  const restam = Number(r.headers.get("x-ratelimit-remaining"));
  if (Number.isFinite(limite) && limite > 0) estado.limite = limite;
  if (r.headers.has("x-ratelimit-remaining") && Number.isFinite(restam) && restam <= 1) pausar();
}

/** A resposta (já lida) indica limite por minuto? HTTP 429 ou `errors.rateLimit`. */
function ehLimite(status: number, corpo: unknown) {
  if (status === 429) return true;
  const errs = (corpo as { errors?: unknown } | null)?.errors;
  const chaves = Array.isArray(errs) ? errs.map(String) : errs && typeof errs === "object" ? Object.keys(errs) : [];
  return chaves.some((k) => k.toLowerCase() === "ratelimit");
}

/**
 * Consulta a API-Football no ritmo do plano e devolve status + corpo JSON (null se não for JSON).
 * Lança `LimitePorMinuto` quando não dá para esperar; falhas de rede viram exceção do fetch.
 */
export async function consultarApiFutebol(path: string, init: { timeoutMs?: number } = {}): Promise<{ status: number; corpo: any }> {
  const key = process.env["API_FOOTBALL_KEY"]?.trim();
  if (!key) return { status: 401, corpo: { errors: { token: "API_FOOTBALL_KEY não configurada" }, response: [] } };
  for (let tentativa = 0; ; tentativa++) {
    await esperarVez();
    const r = await fetch(`https://v3.football.api-sports.io/${path}`, {
      headers: { "x-apisports-key": key },
      ...(init.timeoutMs ? { signal: AbortSignal.timeout(init.timeoutMs) } : {}),
    });
    lerCabecalhos(r);
    const corpo = await r.json().catch(() => null);
    if (!ehLimite(r.status, corpo)) return { status: r.status, corpo };
    pausar();
    // Limite por minuto: em modo paciente, espera o minuto virar (até 3 vezes); senão, uma tentativa curta.
    if (paciente() && tentativa < 3) continue;
    if (!paciente() && tentativa === 0) { await dormir(2000); estado.pausaAte = 0; estado.proxima = 0; continue; }
    return { status: r.status, corpo };
  }
}
