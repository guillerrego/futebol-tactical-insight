-- Craque IA: banco novo do zero (fora do Lovable).
-- Cole tudo no SQL Editor do projeto novo do Supabase e clique em Run. Pode rodar uma vez só.

-- ===== 0000_create_previsoes.sql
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

-- ===== 0001_create_resultados.sql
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

-- ===== 0002_create_private_apostas.sql
CREATE TABLE public.apostas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL DEFAULT auth.uid(),
 fixture_id bigint NOT NULL,
 jogo text NOT NULL,
 mercado text NOT NULL,
 probabilidade numeric NOT NULL,
 unidades numeric NOT NULL CHECK (unidades > 0),
 unidade_centavos integer NOT NULL DEFAULT 2222 CHECK (unidade_centavos > 0),
 odd numeric NOT NULL CHECK (odd > 1),
 status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','ganhou','perdeu','anulada')),
 criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.apostas TO authenticated;
GRANT ALL ON public.apostas TO service_role;
ALTER TABLE public.apostas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Apostas pessoais" ON public.apostas FOR ALL TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE INDEX apostas_usuario_data ON public.apostas (user_id, criado_em DESC);

-- ===== 0003_apostas_multiplas.sql
ALTER TABLE public.apostas ADD COLUMN pernas jsonb;

-- ===== 0004_football_ai_analysis_cache.sql
CREATE TABLE public.analises_futebol_cache (
 chave text PRIMARY KEY,
 resposta jsonb NOT NULL,
 atualizado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.analises_futebol_cache TO service_role;
ALTER TABLE public.analises_futebol_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Internal analysis cache access" ON public.analises_futebol_cache FOR ALL TO service_role USING (true) WITH CHECK (true);

