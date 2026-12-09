-- 43: SnappyLinks — capa de color sobre la imagen de fondo (para que el texto se lea).
--   bg_overlay        0 a 0.9 (opacidad de la capa). null = 0.2 (lo que se usaba antes, fijo).
--   bg_overlay_color  'dark' | 'light'. null = 'dark'.
-- Estado: APLICADO en producción (2026-12-09). Solo agrega columnas opcionales.
-- Rollback: alter table public.snappylinks drop column bg_overlay, drop column bg_overlay_color;

alter table public.snappylinks
  add column if not exists bg_overlay numeric,
  add column if not exists bg_overlay_color text;
