-- Cupones: se saca la lectura pública. Antes cualquiera (sin cuenta) podía listar los códigos de todos los locales.
-- El carrito ahora valida el código en /api/public/coupon (service role, límite por IP) y el cobro lo revalida en
-- lib/checkoutPricing.ts. Queda solo la política del dueño ("Users can manage their own restaurant coupons"), que
-- usan el panel web y la app Android.
drop policy if exists "Permitir lectura publica de cupones" on public.coupons;
