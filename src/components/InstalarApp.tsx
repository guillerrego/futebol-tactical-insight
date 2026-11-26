import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const CHAVE_DISPENSADO = "craque-ia:instalado-dispensa";

export function InstalarApp() {
  const [evento, setEvento] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [dispensado, setDispensado] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvento(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);

    const naveg = navigator as Navigator & {
      standalone?: boolean;
      userAgentData?: { mobile?: boolean };
    };
    const ehIos =
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.userAgent.includes("Mac") && (navigator as Navigator & { maxTouchPoints?: number }).maxTouchPoints === 2);
    const jaInstalado = Boolean(naveg.standalone) || document.referrer.startsWith("android-app://");
    setIos(ehIos && !jaInstalado);

    try {
      setDispensado(localStorage.getItem(CHAVE_DISPENSADO) === "1");
    } catch {
      /* sem armazenamento: só não mostra o aviso */
    }

    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (dispensado || (!evento && !ios)) return null;

  const dispensar = () => {
    setDispensado(true);
    try {
      localStorage.setItem(CHAVE_DISPENSADO, "1");
    } catch {
      /* ignora */
    }
  };

  const instalar = async () => {
    if (!evento) return;
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    if (outcome === "accepted") dispensar();
    setEvento(null);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-4 shadow-lg">
        <div className="flex items-start gap-3">
          <img src="/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">Instalar o Craque IA</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {evento
                ? "Fica com ícone na tela inicial e abre sem a barra do navegador."
                : "No iPhone: toque em Compartilhar e depois em Adicionar à Tela de Início."}
            </p>
          </div>
          <button
            onClick={dispensar}
            aria-label="Fechar aviso de instalação"
            className="shrink-0 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Agora não
          </button>
        </div>
        {evento && (
          <button
            onClick={instalar}
            className="mt-3 w-full rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Instalar app
          </button>
        )}
      </div>
    </div>
  );
}
