-- 42: Prorrateo pendiente de un cambio de plan (feature/cambio-plan-cobros).
--
-- Cuando un cliente sube de plan y el cobro de la diferencia falla por un error NUESTRO (Mercado Pago no responde,
-- no encontramos la tarjeta, etc.), el plan cambia igual y la diferencia queda anotada acá. El cron de cobro la
-- reintenta una vez por día (hasta 5 veces) y antes de cada intento busca en MP si ya se cobró (external_reference),
-- así nunca se cobra dos veces. Si el banco rechaza la tarjeta, el plan NO cambia y acá no se anota nada.
--
-- Solo agrega columnas opcionales: no cambia nada de lo existente.
--
-- Estado: APLICADO en producción (2026-12-08).
-- Rollback: alter table public.restaurants drop column pending_prorate_amount, drop column pending_prorate_plan,
--   drop column pending_prorate_ref, drop column pending_prorate_attempts, drop column pending_prorate_at;

alter table public.restaurants
  add column if not exists pending_prorate_amount   numeric,
  add column if not exists pending_prorate_plan     text,
  add column if not exists pending_prorate_ref      text,
  add column if not exists pending_prorate_attempts integer not null default 0,
  add column if not exists pending_prorate_at       timestamptz;
