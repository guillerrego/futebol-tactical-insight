CREATE TABLE public.previsoes (
  fixture_id bigint PRIMARY KEY,
  data date NOT NULL,
  liga text NOT NULL,
  casa text NOT NULL,
  fora text NOT NULL,
  hora timestamptz,
  payload jsonb NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX previsoes_data_idx ON public.previsoes (data);
GRANT SELECT ON public.previsoes TO anon, authenticated;
GRANT ALL ON public.previsoes TO service_role;
ALTER TABLE public.previsoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Previsões são públicas" ON public.previsoes FOR SELECT TO anon, authenticated USING (true);