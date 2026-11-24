CREATE TABLE public.resultados (
  fixture_id bigint PRIMARY KEY,
  data date NOT NULL,
  liga text NOT NULL,
  casa_id integer NOT NULL,
  casa text NOT NULL,
  fora_id integer NOT NULL,
  fora text NOT NULL,
  gols_casa integer NOT NULL,
  gols_fora integer NOT NULL
);
CREATE INDEX resultados_casa_idx ON public.resultados (casa_id, data DESC);
CREATE INDEX resultados_fora_idx ON public.resultados (fora_id, data DESC);
GRANT SELECT ON public.resultados TO anon, authenticated;
GRANT ALL ON public.resultados TO service_role;
ALTER TABLE public.resultados ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Resultados são públicos" ON public.resultados FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.dias_sincronizados (
  data date PRIMARY KEY,
  sincronizado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.dias_sincronizados TO service_role;
ALTER TABLE public.dias_sincronizados ENABLE ROW LEVEL SECURITY;