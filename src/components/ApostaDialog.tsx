import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Check, TicketPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { EntrarApostas, useContaApostas } from "./ContaApostas";
import { salvarAposta } from "@/lib/apostas.functions";
import { apostaSchema, dinheiro, nomesStatus, valorAposta, type Aposta, type SelecaoAposta, type StatusAposta } from "@/lib/apostas";

export function ApostaDialog({ selecao, existente, onClose }: { selecao: SelecaoAposta; existente?: Aposta; onClose: () => void }) {
  const { userId, carregando } = useContaApostas();
  const [unidades, setUnidades] = useState(String(existente?.unidades ?? 1).replace(".", ","));
  const [odd, setOdd] = useState(existente ? String(existente.odd).replace(".", ",") : "");
  const [status, setStatus] = useState<StatusAposta>((existente?.status as StatusAposta | undefined) ?? "pendente");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const salvar = useServerFn(salvarAposta);
  const queryClient = useQueryClient();
  const numero = (s: string) => Number(s.replace(",", "."));
  const valor = valorAposta(numero(unidades), existente?.unidade_centavos);
  async function submit(e: FormEvent) {
    e.preventDefault(); setErro("");
    const valores = apostaSchema.safeParse({ ...selecao, unidades: numero(unidades), odd: numero(odd), status });
    if (!valores.success) { setErro("Informe unidades maiores que zero e uma cotação maior que 1."); return; }
    setSalvando(true);
    try {
      await salvar({ data: { ...valores.data, ...(existente ? { id: existente.id } : {}) } });
      await queryClient.invalidateQueries({ queryKey: ["apostas"] });
      setSalvo(true);
    } catch { setErro("Não foi possível salvar. Tente novamente."); }
    finally { setSalvando(false); }
  }
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><TicketPlus />{existente ? "Editar aposta" : "Registrar aposta"}</DialogTitle>
        <DialogDescription>{selecao.jogo} · {selecao.mercado}</DialogDescription>
      </DialogHeader>
      {carregando ? <p>Carregando conta…</p> : !userId ? <EntrarApostas /> : salvo ? <div className="space-y-4">
        <p role="status" className="flex items-center gap-2 text-primary"><Check />Aposta salva.</p>
        <Button onClick={onClose}>Concluir</Button>
      </div> : <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm text-muted-foreground">1 unidade = {dinheiro(existente?.unidade_centavos ?? 2222)}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm">Unidades<input required inputMode="decimal" value={unidades} onChange={(e) => setUnidades(e.target.value)} className="field w-full" /></label>
          <label className="space-y-1 text-sm">Cotação da aposta<input required inputMode="decimal" value={odd} onChange={(e) => setOdd(e.target.value)} className="field w-full" placeholder="Ex.: 1,80" /></label>
        </div>
        <div className="flex justify-between border-y border-border py-3 text-sm"><span>Valor apostado</span><strong>{Number.isFinite(valor) && valor > 0 ? dinheiro(valor) : "—"}</strong></div>
        <label className="block space-y-1 text-sm">Resultado informado<select className="field w-full" value={status} onChange={(e) => setStatus(e.target.value as StatusAposta)}>{Object.entries(nomesStatus).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <Button type="submit" disabled={salvando} className="w-full"><TicketPlus />{salvando ? "Salvando…" : "Salvar aposta"}</Button>
      </form>}
    </DialogContent>
  </Dialog>;
}