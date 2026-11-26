import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Layers, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { EntrarApostas, useContaApostas } from "./ContaApostas";
import { salvarMultipla } from "@/lib/apostas.functions";
import { dinheiro, multiplaSchema, probMultipla, valorAposta, type Perna } from "@/lib/apostas";
import { Prob } from "./Prob";

const chave = (p: Perna) => `${p.fixture_id}|${p.mercado}`;
const Ctx = createContext<{ pernas: Perna[]; adicionar: (p: Perna[]) => void; remover: (p: Perna) => void; limpar: () => void }>({ pernas: [], adicionar: () => {}, remover: () => {}, limpar: () => {} });
export const useBilhete = () => useContext(Ctx);

export function BilheteProvider({ children }: { children: ReactNode }) {
  const [pernas, setPernas] = useState<Perna[]>([]);
  const [aberto, setAberto] = useState(false);
  useEffect(() => { try { setPernas(JSON.parse(localStorage.getItem("bilhete") ?? "[]")); } catch { /* vazio */ } }, []);
  const gravar = (n: Perna[]) => { setPernas(n); localStorage.setItem("bilhete", JSON.stringify(n)); };
  const valor = {
    pernas,
    adicionar: (novas: Perna[]) => gravar([...pernas.filter((p) => !novas.some((n) => chave(n) === chave(p))), ...novas]),
    remover: (p: Perna) => gravar(pernas.filter((x) => chave(x) !== chave(p))),
    limpar: () => gravar([]),
  };
  return <Ctx.Provider value={valor}>{children}
    {pernas.length > 0 && <Button className="fixed bottom-4 right-4 z-40 shadow-lg" onClick={() => setAberto(true)}><Layers />Múltipla ({pernas.length})</Button>}
    {aberto && <BilheteDialog onClose={() => setAberto(false)} />}
  </Ctx.Provider>;
}

const numero = (s: string) => Number(s.replace(",", "."));

function BilheteDialog({ onClose }: { onClose: () => void }) {
  const { pernas, remover, limpar } = useBilhete();
  const { userId, carregando } = useContaApostas();
  const [unidades, setUnidades] = useState("1");
  const [odd, setOdd] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const salvar = useServerFn(salvarMultipla);
  const qc = useQueryClient();
  const v = valorAposta(numero(unidades));
  async function submit(e: FormEvent) {
    e.preventDefault(); setErro("");
    const d = multiplaSchema.safeParse({ pernas, unidades: numero(unidades), odd: numero(odd) });
    if (!d.success) { setErro("A múltipla precisa de pelo menos 2 seleções, unidades maiores que zero e cotação maior que 1."); return; }
    setSalvando(true);
    try { await salvar({ data: d.data }); await qc.invalidateQueries({ queryKey: ["apostas"] }); limpar(); setSalvo(true); }
    catch { setErro("Não foi possível salvar. Tente novamente."); }
    finally { setSalvando(false); }
  }
  return <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg">
      <DialogHeader><DialogTitle className="flex items-center gap-2"><Layers />Aposta múltipla</DialogTitle><DialogDescription>Todas as seleções precisam acertar para a múltipla ganhar.</DialogDescription></DialogHeader>
      {carregando ? <p>Carregando conta…</p> : !userId ? <EntrarApostas /> : salvo ? <div className="space-y-4"><p role="status" className="flex items-center gap-2 text-primary"><Check />Múltipla salva.</p><Button onClick={onClose}>Concluir</Button></div> : <form className="space-y-4" onSubmit={submit}>
        <ul className="space-y-2">{pernas.map((p) => <li key={chave(p)} className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm">
          <div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">{p.jogo}</p><p className="font-medium">{p.mercado} · <Prob prob={p.probabilidade} /></p></div>
          <Button type="button" size="icon" variant="ghost" aria-label={`Remover ${p.mercado}`} onClick={() => remover(p)}><X /></Button>
        </li>)}</ul>
        {pernas.length < 2 && <p className="text-sm text-muted-foreground">Adicione mais uma seleção de outro jogo pela janela "Apostas".</p>}
        <p className="text-sm text-muted-foreground">Chance combinada: <Prob prob={probMultipla(pernas)} /> · 1 unidade = {dinheiro(2222)}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm">Unidades<input required inputMode="decimal" value={unidades} onChange={(e) => setUnidades(e.target.value)} className="field w-full" /></label>
          <label className="space-y-1 text-sm">Cotação total<input required inputMode="decimal" value={odd} onChange={(e) => setOdd(e.target.value)} className="field w-full" placeholder="Ex.: 3,50" /></label>
        </div>
        <div className="flex justify-between border-y border-border py-3 text-sm"><span>Valor apostado</span><strong>{Number.isFinite(v) && v > 0 ? dinheiro(v) : "—"}</strong></div>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <div className="flex gap-2"><Button type="button" variant="outline" onClick={limpar}>Limpar</Button><Button type="submit" disabled={salvando} className="flex-1"><Layers />{salvando ? "Salvando…" : "Salvar múltipla"}</Button></div>
      </form>}
    </DialogContent>
  </Dialog>;
}
