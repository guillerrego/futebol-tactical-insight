import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { analiseSalvaSchema, type AnaliseSalva } from "@/lib/oportunidades-inicio";
import { useContaApostas } from "./ContaApostas";

const AnalisesContext = createContext<{
  analises: Record<number, AnaliseSalva>;
  registrar: (id: number, resposta: Omit<AnaliseSalva, "recebidaEm">) => void;
}>({ analises: {}, registrar: () => {} });
export const useAnalises = () => useContext(AnalisesContext);

export function AnalisesProvider({ children }: { children: ReactNode }) {
  const { userId } = useContaApostas();
  return <AnalisesDaConta key={userId ?? "visitante"} userId={userId}>{children}</AnalisesDaConta>;
}
function AnalisesDaConta({ children, userId }: { children: ReactNode; userId: string | null }) {
  const [analises, setAnalises] = useState<Record<number, AnaliseSalva>>({});
  const [pronto, setPronto] = useState(false);
  const chave = userId ? `craque-ia:analises:${userId}` : null;
  useEffect(() => {
    if (chave) {
      try {
        const raw = localStorage.getItem(chave);
        if (raw) {
          const parsed = z.record(z.string(), analiseSalvaSchema).safeParse(JSON.parse(raw));
          if (parsed.success) setAnalises(parsed.data);
        }
      } catch { /* A análise continua disponível quando o armazenamento está bloqueado. */ }
    }
    setPronto(true);
  }, [chave]);
  useEffect(() => {
    if (!pronto || !chave) return;
    try { localStorage.setItem(chave, JSON.stringify(analises)); } catch { /* Sem persistência local. */ }
  }, [analises, chave, pronto]);
  function registrar(id: number, resposta: Omit<AnaliseSalva, "recebidaEm">) {
    setAnalises((anteriores) => ({ ...anteriores, [id]: { ...resposta, recebidaEm: Date.now() } }));
  }
  return <AnalisesContext.Provider value={{ analises, registrar }}>{children}</AnalisesContext.Provider>;
}