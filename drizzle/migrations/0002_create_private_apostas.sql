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