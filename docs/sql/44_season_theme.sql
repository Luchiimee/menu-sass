-- 44: Temáticas por fecha (Navidad, Año Nuevo, Halloween) en el menú y, si se elige, en SnappyLinks.
--   season_theme  null | 'navidad' | 'anionuevo' | 'halloween'
--   season_until  hasta cuándo se muestra (después se apaga sola). null = sin fecha de fin.
--   season_bio    también en SnappyLinks.
-- Estado: APLICADO en producción (2026-12-09). Solo agrega columnas.
-- Rollback: alter table public.restaurants drop column season_theme, drop column season_until, drop column season_bio;

alter table public.restaurants
  add column if not exists season_theme text,
  add column if not exists season_until timestamptz,
  add column if not exists season_bio boolean not null default false;
