// Cupom: seleções escolhidas no app antes de registrar a aposta. Fica só neste navegador.
import { useEffect, useState } from "react";

export type SelecaoCupom = { fixture_id: number; jogo: string; mercado: string; probabilidade: number };

const CHAVE = "craque-ia:cupom";
const EVENTO = "craque-ia:cupom";
export const MAX_SELECOES = 20;
export const idSelecao = (s: Pick<SelecaoCupom, "fixture_id" | "mercado">) => `${s.fixture_id}|${s.mercado}`;

export function lerCupom(): SelecaoCupom[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? "[]");
    return Array.isArray(v) ? v.filter((s) => s && typeof s.mercado === "string" && typeof s.jogo === "string").slice(0, MAX_SELECOES) : [];
  } catch { return []; }
}

export function gravarCupom(lista: SelecaoCupom[]) {
  try { localStorage.setItem(CHAVE, JSON.stringify(lista.slice(0, MAX_SELECOES))); } catch { /* sem armazenamento: o cupom vale só nesta tela */ }
  try { window.dispatchEvent(new Event(EVENTO)); } catch { /* ignora */ }
}

/** Junta seleções sem repetir a mesma (mesmo jogo e mercado). */
export function juntarSelecoes(atual: SelecaoCupom[], novas: SelecaoCupom[]): SelecaoCupom[] {
  const vistos = new Set(atual.map(idSelecao));
  return [...atual, ...novas.filter((s) => !vistos.has(idSelecao(s)) && (vistos.add(idSelecao(s)), true))].slice(0, MAX_SELECOES);
}

export function useCupom() {
  const [lista, setLista] = useState<SelecaoCupom[]>([]);
  useEffect(() => {
    const ler = () => setLista(lerCupom());
    ler();
    window.addEventListener(EVENTO, ler);
    window.addEventListener("storage", ler);
    return () => { window.removeEventListener(EVENTO, ler); window.removeEventListener("storage", ler); };
  }, []);
  return {
    lista,
    tem: (s: Pick<SelecaoCupom, "fixture_id" | "mercado">) => lista.some((x) => idSelecao(x) === idSelecao(s)),
    adicionar: (novas: SelecaoCupom[]) => gravarCupom(juntarSelecoes(lerCupom(), novas)),
    remover: (s: Pick<SelecaoCupom, "fixture_id" | "mercado">) => gravarCupom(lerCupom().filter((x) => idSelecao(x) !== idSelecao(s))),
    limpar: () => gravarCupom([]),
  };
}
