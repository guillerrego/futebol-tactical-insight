CREATE TABLE public.analises_futebol_cache (
 chave text PRIMARY KEY,
 resposta jsonb NOT NULL,
 atualizado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.analises_futebol_cache TO service_role;
ALTER TABLE public.analises_futebol_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal analysis cache access" ON public.analises_futebol_cache FOR ALL TO service_role USING (true) WITH CHECK (true);