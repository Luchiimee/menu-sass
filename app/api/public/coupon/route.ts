// POST /api/public/coupon { rid, code } — ¿el cupón vale para este local? Lo usa el carrito del menú al tocar "Aplicar".
// PÚBLICO. La tabla coupons ya no se puede leer desde el navegador (antes cualquiera podía listar los códigos de todos los
// locales): se consulta acá con service role y se devuelve solo el cupón pedido, si existe.
// El descuento real se vuelve a validar al cobrar (lib/checkoutPricing.ts): esto es solo para mostrarlo en el carrito.
// Límite por IP (lib/rateLimit.ts) para que no se puedan probar códigos a lo bruto; si no se puede contar, sigue.

import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { limitByIp } from '@/lib/rateLimit';
import { RATE_LIMITS } from '@/lib/rateLimitCore';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { 'Cache-Control': 'no-store' };
const no = (reason: string, status = 200) => NextResponse.json({ ok: false, reason }, { status, headers: NO_STORE });

export async function POST(req: Request) {
  const limited = await limitByIp(req, 'coupon', RATE_LIMITS.couponPerIp, 'open', { ok: false, reason: 'rate_limited' });
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const rid = typeof body?.rid === 'string' ? body.rid : '';
  const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
  if (!UUID.test(rid) || code.length === 0 || code.length > 50) return no('invalid', 400);

  const { data: coupon, error } = await getSupabaseAdmin()
    .from('coupons')
    .select('code, discount_percent, starts_at, expires_at')
    .eq('restaurant_id', rid)
    .eq('code', code)
    .eq('is_active', true)
    .maybeSingle();
  if (error) {
    console.error('[public/coupon] code=QUERY_FAILED');
    return no('error', 500);
  }
  if (!coupon) return no('not_found');
  const now = Date.now();
  if (coupon.starts_at && now < new Date(coupon.starts_at).getTime()) return no('not_started');
  if (coupon.expires_at && now > new Date(coupon.expires_at).getTime()) return no('expired');
  return NextResponse.json(
    { ok: true, coupon: { code: coupon.code, discount_percent: coupon.discount_percent } },
    { headers: NO_STORE },
  );
}
