import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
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
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  async function entrar(criar: boolean) {
    setOcupado(true); setErro(""); setAviso("");
    try {
      if (criar) {
        const { data, error } = await supabase.auth.signUp({
          email, password: senha,
          options: { emailRedirectTo: window.location.origin + window.location.pathname },
        });
        if (error) setErro(error.message.includes("already") ? "Esse e-mail já tem conta. Use Entrar." : "Não foi possível criar a conta: " + error.message);
        else if (!data.session) setAviso("Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) setErro(error.message.includes("confirm") ? "Confirme o e-mail pelo link que enviamos antes de entrar." : "E-mail ou senha incorretos.");
      }
    } catch { setErro("Não foi possível entrar. Tente novamente."); }
    finally { setOcupado(false); }
  }
  const valido = email.includes("@") && senha.length >= 6;
  return <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valido) void entrar(false); }}>
    <p className="text-sm text-muted-foreground">Entre para consultar as oportunidades EV+ e usar a análise com IA.</p>
    <div className="flex flex-col gap-2 sm:flex-row">
      <input type="email" autoComplete="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)}
        className="flex-1 rounded-md border bg-background px-3 py-2 text-sm" />
      <input type="password" autoComplete="current-password" placeholder="Senha (6+ caracteres)" value={senha} onChange={(e) => setSenha(e.target.value)}
        className="flex-1 rounded-md border bg-background px-3 py-2 text-sm" />
    </div>
    <div className="flex flex-col gap-2 sm:flex-row">
      <Button type="submit" className="flex-1" disabled={ocupado || !valido}>Entrar</Button>
      <Button type="button" variant="outline" className="flex-1" disabled={ocupado || !valido} onClick={() => entrar(true)}>Criar conta</Button>
    </div>
    {aviso && <p className="text-sm text-muted-foreground">{aviso}</p>}
    {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
  </form>;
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