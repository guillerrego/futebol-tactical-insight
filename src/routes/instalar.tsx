import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

/** Página de instalação do app (pedido do usuário em 14/12/2026): botão que abre a janela de instalação do Chrome/Edge. */
export const Route = createFileRoute("/instalar")({
  head: () => ({ meta: [{ title: "Instalar o Craque IA" }, { name: "description", content: "Instale o Craque IA no PC ou no celular." }] }),
  component: Pagina,
});

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

function Pagina() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [estado, setEstado] = useState<"esperando" | "instalado" | "recusado" | "ja-instalado">("esperando");
  const [iphone, setIphone] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) setEstado("ja-instalado");
    setIphone(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const guardar = (e: Event) => { e.preventDefault(); setEvento(e as EventoInstalar); };
    const instalado = () => setEstado("instalado");
    window.addEventListener("beforeinstallprompt", guardar);
    window.addEventListener("appinstalled", instalado);
    return () => { window.removeEventListener("beforeinstallprompt", guardar); window.removeEventListener("appinstalled", instalado); };
  }, []);

  async function instalar() {
    if (!evento) return;
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    setEstado(outcome === "accepted" ? "instalado" : "recusado");
    setEvento(null);
  }

  return <main className="mx-auto max-w-xl px-4 py-10 text-center">
    <Link to="/" className="font-display text-sm tracking-[0.3em] text-accent">← CRAQUE IA</Link>
    <img src="/icon-192.png" alt="" width={96} height={96} className="mx-auto mt-6 rounded-2xl" />
    <h1 className="mt-4 font-display text-4xl text-foreground">Instalar o Craque IA</h1>
    <p className="mt-2 text-sm text-muted-foreground">O app ganha ícone próprio, abre em janela própria e se atualiza sozinho.</p>

    {estado === "ja-instalado" ? <p className="mt-6 rounded-lg border border-primary bg-primary/10 p-3 text-foreground">✅ Você já está usando o app instalado.</p>
      : estado === "instalado" ? <p className="mt-6 rounded-lg border border-primary bg-primary/10 p-3 text-foreground">✅ Instalado! Procure o ícone do Craque IA na área de trabalho ou no menu Iniciar.</p>
      : evento ? <Button className="mt-6 h-12 px-8 text-base" onClick={() => void instalar()}>⬇️ Instalar Craque IA</Button>
      : iphone ? <div className="mt-6 rounded-lg border border-border bg-card p-4 text-left text-sm text-foreground">
          <p className="font-semibold">No iPhone (Safari):</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5"><li>Toque em <strong>Compartilhar</strong> (quadrado com a seta para cima).</li><li>Escolha <strong>Adicionar à Tela de Início</strong>.</li><li>Toque em <strong>Adicionar</strong>.</li></ol>
        </div>
      : <div className="mt-6 rounded-lg border border-border bg-card p-4 text-left text-sm text-foreground">
          <p>Se o botão de instalar não apareceu em alguns segundos:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li><strong>Chrome (PC):</strong> clique no ícone de instalar no canto direito da barra de endereço, ou no menu <strong>⋮ → Transmitir, salvar e compartilhar → Instalar página como app</strong>.</li>
            <li><strong>Edge (PC):</strong> menu <strong>⋯ → Aplicativos → Instalar este site como aplicativo</strong>.</li>
            <li><strong>Android (Chrome):</strong> menu <strong>⋮ → Instalar app</strong>.</li>
            <li>Se nada aparecer, o app provavelmente já está instalado: veja em <code>chrome://apps</code>.</li>
          </ul>
        </div>}
    {estado === "recusado" && <p className="mt-3 text-sm text-muted-foreground">Instalação cancelada. Recarregue a página para tentar de novo.</p>}
  </main>;
}
