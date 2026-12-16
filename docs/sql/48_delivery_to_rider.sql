-- Quién se queda con la plata del envío (se elige en Rentabilidad, web y app).
-- true (por defecto, como siempre) = el repartidor: se resta del neto de la Caja.
-- false = el local: no se resta de la Caja y se suma en Rentabilidad. Los cierres ya guardados no cambian.
alter table public.restaurants add column if not exists delivery_to_rider boolean not null default true;
