-- Avisos programados (SuperAdmin → Avisos → Programar). Vercel Hobby solo permite crons diarios, así que el disparo
-- lo hace pg_cron en Supabase cada 5 minutos llamando a /api/cron/announcements.
-- La clave vive en el Vault de Supabase y en la variable ANNOUNCEMENTS_CRON_SECRET de Vercel (mismo valor, no va acá).
alter table public.snappy_announcements
  add column if not exists status text not null default 'sent',
  add column if not exists send_at timestamptz,
  add column if not exists sent_at timestamptz;
alter table public.snappy_announcements drop constraint if exists snappy_announcements_status_check;
alter table public.snappy_announcements add constraint snappy_announcements_status_check
  check (status in ('scheduled', 'sending', 'sent', 'canceled', 'failed'));
create index if not exists snappy_announcements_due_idx on public.snappy_announcements (send_at) where status = 'scheduled';

-- select vault.create_secret('<clave>', 'announcements_cron_secret', 'Clave para /api/cron/announcements');
select cron.schedule('snappy-announcements', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://snappy.uno/api/cron/announcements',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'announcements_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$);
