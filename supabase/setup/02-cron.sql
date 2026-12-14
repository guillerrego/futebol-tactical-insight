-- Craque IA: atualização automática dos jogos (a cada hora, no minuto 7).
-- Rode DEPOIS que o app estiver publicado na Cloudflare.
-- Antes de rodar, troque as duas linhas marcadas:
--   ENDERECO_DO_APP  -> endereço do worker, ex.: https://craque-ia.SEU-USUARIO.workers.dev
--   SEU_CRON_SECRET  -> o mesmo valor do secret CRON_SECRET na Cloudflare

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- O segredo fica no Vault do Supabase, não no texto do agendamento.
select vault.create_secret('SEU_CRON_SECRET', 'craque_cron_secret');           -- << trocar
select vault.create_secret('ENDERECO_DO_APP', 'craque_endereco_app');          -- << trocar

select cron.schedule(
  'craque-atualizar-jogos',
  '7 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'craque_endereco_app')
           || '/api/public/jobs/atualizar-jogos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'craque_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- Conferir depois de uma hora:
--   select * from cron.job_run_details order by start_time desc limit 5;
--   select status_code, content from net._http_response order by created desc limit 5;
-- Para trocar o segredo: select vault.update_secret((select id from vault.secrets where name='craque_cron_secret'), 'NOVO_VALOR');
-- Para parar: select cron.unschedule('craque-atualizar-jogos');
