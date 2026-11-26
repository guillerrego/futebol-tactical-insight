import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Check, TicketPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { EntrarApostas, useContaApostas } from "./ContaApostas";
import { salvarAposta, salvarMultipla } from "@/lib/apostas.functions";
import { multiplaSchema, probMultipla, apostaSchema, dinheiro, nomesStatus, valorAposta, type Aposta, type SelecaoAposta, type StatusAposta } from "@/lib/apostas";
import { textoOdd } from "@/lib/odd";
import { Prob } from "./Prob";
import { useBilhete } from "./Bilhete";
import { Layers } from "lucide-react";

const numero = (s: string) => Number(s.replace(",", "."));

export function ApostaDialog({ selecao, existente, opcoes, onClose }: { selecao: SelecaoAposta; existente?: Aposta; opcoes?: SelecaoAposta[] | undefined; onClose: () => void }) {
  const { userId, carregando } = useContaApostas();
  const [unidades, setUnidades] = useState(String(existente?.unidades ?? 1).replace(".", ","));
  const [odd, setOdd] = useState(existente ? String(existente.odd).replace(".", ",") : "");
  const [status, setStatus] = useState<StatusAposta>((existente?.status as StatusAposta | undefined) ?? "pendente");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(0);
  const salvar = useServerFn(salvarAposta);
  const bilhete = useBilhete();
  const salvarMult = useServerFn(salvarMultipla);
  const [unica, setUnica] = useState(false);
  const queryClient = useQueryClient();
  const valor = valorAposta(numero(unidades), existente?.unidade_centavos);

  // Modo múltiplo: várias apostas do mesmo jogo de uma vez
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  const [detalhes, setDetalhes] = useState<Record<string, { unidades: string; odd: string }>>({});
  const multiplo = !existente && !!opcoes?.length;
  const lista = multiplo ? opcoes.filter((o, i) => opcoes.findIndex((x) => x.mercado === o.mercado) === i) : [];
  const selecionadas = lista.filter((o) => marcadas[o.mercado]);
  const totalMultiplo = selecionadas.reduce((s, o) => {
    const d = detalhes[o.mercado];
    const v = d ? valorAposta(numero(d.unidades)) : 0;
    return s + (Number.isFinite(v) && v > 0 ? v : 0);
  }, 0);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErro("");
    if (multiplo && unica) {
      const pernas = selecionadas.map(({ fixture_id, jogo, mercado, probabilidade }) => ({ fixture_id, jogo, mercado, probabilidade }));
      const d = multiplaSchema.safeParse({ pernas, unidades: numero(unidades), odd: numero(odd) });
      if (!d.success) { setErro("Marque pelo menos 2 mercados e informe unidades maiores que zero e uma cotação total maior que 1."); return; }
      setSalvando(true);
      try { await salvarMult({ data: d.data }); await queryClient.invalidateQueries({ queryKey: ["apostas"] }); setSalvo(1); }
      catch { setErro("Não foi possível salvar. Tente novamente."); }
      finally { setSalvando(false); }
      return;
    }
    if (multiplo) {
      if (!selecionadas.length) { setErro("Marque pelo menos uma aposta."); return; }
      const valores = selecionadas.map((o) => {
        const d = detalhes[o.mercado] ?? { unidades: "1", odd: "" };
        return apostaSchema.safeParse({ ...o, unidades: numero(d.unidades), odd: numero(d.odd), status });
      });
      if (valores.some((v) => !v.success)) { setErro("Informe unidades maiores que zero e uma cotação maior que 1 em cada aposta marcada."); return; }
      const dados = valores.flatMap((v) => (v.success ? [v.data] : []));
      setSalvando(true);
      try {
        await Promise.all(dados.map((d) => salvar({ data: d })));
        await queryClient.invalidateQueries({ queryKey: ["apostas"] });
        setSalvo(selecionadas.length);
      } catch { setErro("Não foi possível salvar. Tente novamente."); }
      finally { setSalvando(false); }
      return;
    }
    const valores = apostaSchema.safeParse({ ...selecao, unidades: numero(unidades), odd: numero(odd), status });
    if (!valores.success) { setErro("Informe unidades maiores que zero e uma cotação maior que 1."); return; }
    setSalvando(true);
    try {
      await salvar({ data: { ...valores.data, ...(existente ? { id: existente.id } : {}) } });
      await queryClient.invalidateQueries({ queryKey: ["apostas"] });
      setSalvo(1);
    } catch { setErro("Não foi possível salvar. Tente novamente."); }
    finally { setSalvando(false); }
  }

  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><TicketPlus />{existente ? "Editar aposta" : multiplo ? "Apostas do jogo" : "Registrar aposta"}</DialogTitle>
        <DialogDescription>{selecao.jogo}{multiplo ? "" : ` · ${selecao.mercado}`}</DialogDescription>
      </DialogHeader>
      {carregando ? <p>Carregando conta…</p> : !userId ? <EntrarApostas /> : salvo ? <div className="space-y-4">
        <p role="status" className="flex items-center gap-2 text-primary"><Check />{salvo > 1 ? `${salvo} apostas salvas.` : "Aposta salva."}</p>
        <Button onClick={onClose}>Concluir</Button>
      </div> : multiplo ? <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm text-muted-foreground">Marque as apostas deste jogo e informe unidades e cotação de cada uma. 1 unidade = {dinheiro(2222)}</p>
        <label className="flex items-center gap-2 rounded-lg border border-primary/40 p-3 text-sm font-medium"><Checkbox checked={unica} onCheckedChange={(c) => setUnica(c === true)} />Juntar em uma aposta só (múltipla com valor único)</label>
        <ul className="space-y-2">
          {lista.map((o) => {
            const marcada = !!marcadas[o.mercado];
            const d = detalhes[o.mercado] ?? { unidades: "1", odd: "" };
            return <li key={o.mercado} className={`rounded-lg border p-3 ${marcada ? "border-primary bg-primary/10" : "border-border"}`}>
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox checked={marcada} onCheckedChange={(c) => setMarcadas((m) => ({ ...m, [o.mercado]: c === true }))} />
                <span>{o.mercado}</span>
                <span className="ml-auto text-xs text-muted-foreground"><Prob prob={o.probabilidade} />{textoOdd(o.probabilidade) && <span className="text-destructive"> · {textoOdd(o.probabilidade)}</span>}</span>
              </label>
              {marcada && !unica && <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="space-y-1 text-xs">Unidades<input required inputMode="decimal" value={d.unidades} onChange={(e) => setDetalhes((x) => ({ ...x, [o.mercado]: { ...d, unidades: e.target.value } }))} className="field w-full" /></label>
                <label className="space-y-1 text-xs">Cotação<input required inputMode="decimal" value={d.odd} placeholder="Ex.: 1,80" onChange={(e) => setDetalhes((x) => ({ ...x, [o.mercado]: { ...d, odd: e.target.value } }))} className="field w-full" /></label>
              </div>}
            </li>;
          })}
        </ul>
        {unica ? <>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-sm">Unidades<input required inputMode="decimal" value={unidades} onChange={(e) => setUnidades(e.target.value)} className="field w-full" /></label>
            <label className="space-y-1 text-sm">Cotação total<input required inputMode="decimal" value={odd} onChange={(e) => setOdd(e.target.value)} className="field w-full" placeholder="Ex.: 2,40" /></label>
          </div>
          <div className="flex justify-between border-y border-border py-3 text-sm"><span>{selecionadas.length} mercados · chance <Prob prob={probMultipla(selecionadas)} /></span><strong>{Number.isFinite(valor) && valor > 0 ? dinheiro(valor) : "—"}</strong></div>
        </> : <div className="flex justify-between border-y border-border py-3 text-sm"><span>Total apostado ({selecionadas.length} {selecionadas.length === 1 ? "aposta" : "apostas"})</span><strong>{totalMultiplo > 0 ? dinheiro(totalMultiplo) : "—"}</strong></div>}
        <label className="block space-y-1 text-sm">Resultado informado<select className="field w-full" value={status} onChange={(e) => setStatus(e.target.value as StatusAposta)}>{Object.entries(nomesStatus).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <Button type="button" variant="outline" className="w-full" disabled={!selecionadas.length} onClick={() => { bilhete.adicionar(selecionadas.map(({ fixture_id, jogo, mercado, probabilidade }) => ({ fixture_id, jogo, mercado, probabilidade }))); onClose(); }}><Layers />Adicionar à múltipla{selecionadas.length ? ` (${selecionadas.length})` : ""}</Button>
        <Button type="submit" disabled={salvando} className="w-full"><TicketPlus />{salvando ? "Salvando…" : unica ? "Salvar múltipla" : `Salvar ${selecionadas.length || ""} ${selecionadas.length === 1 ? "aposta" : "apostas"}`}</Button>
      </form> : <form className="space-y-4" onSubmit={submit}>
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
