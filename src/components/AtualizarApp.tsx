import { useEffect, useState } from "react";
import { arquivosAssets, versaoNova } from "@/lib/versao-app";

/**
 * Apps instalados (computador e celular) ficam abertos com a versão antiga. Ao voltar para o app e a cada 5 minutos,
 * confere se há versão nova publicada: ao reabrir o app ela entra sozinha; com o app em uso, aparece o aviso.
 */
export function AtualizarApp() {
  const [nova, setNova] = useState(false);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    const atuais = () => arquivosAssets(document.documentElement.outerHTML);
    let ocupado = false;
    async function conferir(aoVoltar: boolean) {
      if (ocupado || !navigator.onLine) return;
      ocupado = true;
      try {
        const r = await fetch(`/?v=${Date.now()}`, { cache: "no-store", credentials: "same-origin" });
        if (!r.ok) return;
        if (versaoNova(atuais(), arquivosAssets(await r.text()))) {
          if (aoVoltar) window.location.reload();
          else setNova(true);
        }
      } catch { /* sem conexão: tenta depois */ } finally { ocupado = false; }
    }
    const visivel = () => { if (document.visibilityState === "visible") void conferir(true); };
    document.addEventListener("visibilitychange", visivel);
    window.addEventListener("focus", visivel);
    const t = window.setInterval(() => void conferir(false), 5 * 60_000);
    void conferir(false);
    return () => { document.removeEventListener("visibilitychange", visivel); window.removeEventListener("focus", visivel); window.clearInterval(t); };
  }, []);
  if (!nova) return null;
  return <div role="status" className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-3 bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg">
    Nova versão do Craque IA disponível.
    <button type="button" onClick={() => window.location.reload()} className="rounded-md bg-primary-foreground px-3 py-1 text-primary">Atualizar agora</button>
  </div>;
}
