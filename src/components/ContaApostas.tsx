import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Button } from "@/components/ui/button";

const ContaContext = createContext<{ userId: string | null; carregando: boolean }>({ userId: null, carregando: true });
export const useContaApostas = () => useContext(ContaContext);
export function ContaApostasProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const queryClient = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    let ativo = true;
    void supabase.auth.getUser().then(({ data }) => { if (ativo) { setUserId(data.user?.id ?? null); setCarregando(false); } });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "INITIAL_SESSION" && event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setUserId(session?.user.id ?? null); setCarregando(false);
      if (event === "SIGNED_OUT") queryClient.clear();
      else if (event !== "INITIAL_SESSION") void queryClient.invalidateQueries({ queryKey: ["apostas"] });
      if (event !== "INITIAL_SESSION") void router.invalidate();
    });
    return () => { ativo = false; data.subscription.unsubscribe(); };
  }, [queryClient, router]);
  return <ContaContext.Provider value={{ userId, carregando }}>{children}</ContaContext.Provider>;
}

export function EntrarApostas() {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  async function entrar(provider: "google" | "lovable") {
    setOcupado(true); setErro("");
    try {
      const r = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin + window.location.pathname });
      if (r.error) {
        const motivo = r.error.message.toLowerCase();
        setErro(motivo.includes("blocked")
          ? "A janela de entrada foi bloqueada. Permita pop-ups para este site e tente novamente."
          : motivo.includes("cancel")
            ? "A entrada foi cancelada. Clique novamente para entrar."
            : motivo.includes("timed out") || motivo.includes("timeout")
              ? "A entrada demorou demais. Tente novamente e conclua na janela de entrada."
              : "Não foi possível entrar. Tente novamente.");
      }
    } catch { setErro("Não foi possível entrar. Tente novamente."); }
    finally { setOcupado(false); }
  }
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">Entre para consultar as oportunidades EV+ e usar a análise com IA.</p>
    {ocupado && <p role="status" className="text-sm text-muted-foreground">Abrindo sua entrada… Conclua na janela de entrada. Se ela estiver atrás do app, volte para ela; fechar a janela permite tentar de novo.</p>}
    <div className="flex flex-col gap-2 sm:flex-row">
      <Button variant="outline" className="google-sign-in flex-1" disabled={ocupado} onClick={() => entrar("google")}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
        Continuar com Google
      </Button>
      <Button variant="outline" className="flex-1" disabled={ocupado} onClick={() => entrar("lovable")}><LovableMark />Continuar com Lovable</Button>
    </div>
    {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
  </div>;
}

export function SairApostas() {
  const queryClient = useQueryClient();
  const [erro, setErro] = useState("");
  async function sair() {
    await queryClient.cancelQueries({ queryKey: ["apostas"] });
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) setErro("Não foi possível sair.");
  }
  return <><Button variant="ghost" size="sm" onClick={sair}>Sair da conta</Button>{erro && <p role="alert">{erro}</p>}</>;
}