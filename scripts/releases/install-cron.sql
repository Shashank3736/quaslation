-- Operator step on the target Supabase project after deployment verification.
-- Enable Cron, pg_net and Vault first. See README.md for the two Vault entries.
-- The job reads secrets on every invocation so rotation does not require editing it.
begin;
do $check$
begin
  if not exists (select from pg_extension where extname = 'pg_cron')
     or not exists (select from pg_extension where extname = 'pg_net')
     or to_regclass('vault.decrypted_secrets') is null then
    raise exception 'Enable pg_cron, pg_net and Vault first';
  end if;
  if not exists (select from vault.decrypted_secrets where name = 'release_endpoint'
      and decrypted_secret ~ '^https://[a-zA-Z0-9.-]+/api/cron/releases$')
     or not exists (select from vault.decrypted_secrets where name = 'release_cron_secret'
      and length(decrypted_secret) >= 32) then
    raise exception 'Check release_endpoint and release_cron_secret in Vault';
  end if;
end;
$check$;

select cron.schedule('quaslation-release-minute', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'release_endpoint'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'release_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
$job$);
commit;
