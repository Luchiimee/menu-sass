-- Avisos de Snappy a los dueños (SuperAdmin → Avisos): historial de lo que se mandó.
-- Solo lo lee y escribe el servidor con service role (RLS activo y sin políticas: nadie más la ve).
create table if not exists public.snappy_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 65),
  body text not null check (char_length(btrim(body)) between 1 and 240),
  audience text not null default 'all' check (audience in ('all', 'trialing', 'light', 'go', 'plus')),
  screen text check (screen in ('cupones', 'pagos', 'personalizar', 'productos', 'plan', 'reservas')),
  image_url text,                      -- imagen opcional (bucket images/announcements), se ve al desplegar
  restaurants int not null default 0,  -- locales alcanzados (con al menos un celular con la app)
  devices int not null default 0,      -- celulares a los que se mandó
  delivered int not null default 0,    -- envíos que Firebase aceptó
  status text not null default 'sent' check (status in ('scheduled', 'sending', 'sent', 'canceled', 'failed')),
  send_at timestamptz,                 -- programados: cuándo sale (lo manda /api/cron/announcements)
  sent_at timestamptz,
  created_by text,
  created_at timestamptz not null default now()
);
alter table public.snappy_announcements enable row level security;
