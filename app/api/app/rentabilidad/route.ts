// GET /api/app/rentabilidad?period=today|yesterday|week|month|custom&start=YYYY-MM-DD&end=YYYY-MM-DD
// Rentabilidad para la app Android (Más → Resumen y rentabilidad). Mismas cuentas que /dashboard/rentabilidad
// (lib/rentabilidadReport.ts). Sesión por cookie o "Authorization: Bearer" (getSessionUser). El local sale de la
// sesión, nunca del pedido. Mismo permiso por plan que la web: Plus, o Go con acceso beta.
import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { hasBetaAccess } from '@/lib/access';
import { rentRange, loadRentabilidad, summarizeRentabilidad, todayAR, type RentPeriod } from '@/lib/rentabilidadReport';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const PERIODS: RentPeriod[] = ['today', 'yesterday', 'week', 'month', 'custom'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401, headers: NO_STORE });

  const db = getSupabaseAdmin();
  const { data: rest } = await db
    .from('restaurants').select('id, subscription_plan, cash_close_hour, delivery_to_rider').eq('user_id', user.id).maybeSingle();
  if (!rest) return NextResponse.json({ error: 'Sin local' }, { status: 404, headers: NO_STORE });

  const plan = rest.subscription_plan;
  const locked = plan === 'plus' ? false : plan === 'go' ? !hasBetaAccess(user.email) : true;
  if (locked) return NextResponse.json({ locked: true }, { headers: NO_STORE });

  const sp = req.nextUrl.searchParams;
  const p = sp.get('period') ?? 'today';
  const period: RentPeriod = (PERIODS as string[]).includes(p) ? (p as RentPeriod) : 'today';
  const today = todayAR();
  const start = sp.get('start') ?? today;
  const end = sp.get('end') ?? today;
  if (period === 'custom' && (!DAY.test(start) || !DAY.test(end) || start > end)) {
    return NextResponse.json({ error: 'Rango inválido' }, { status: 400, headers: NO_STORE });
  }
  const closeHour = rest.cash_close_hour?.slice(0, 5) ?? '00:00';

  try {
    const range = rentRange(period, closeHour, start, end, today);
    const r = await loadRentabilidad(db, rest.id, range.start, range.end);
    const { withCost, withoutCost, summary } = summarizeRentabilidad(r.items);
    // La facturación es solo de productos. El envío: si se lo queda el repartidor, no entra; si queda en el
    // local (delivery_to_rider = false), se suma. Los descuentos se restan.
    const deliveryToRider = rest.delivery_to_rider !== false;
    const net = summary.totalRevenue - r.periodDiscounts - summary.totalCost - r.totalExpenses + (deliveryToRider ? 0 : r.deliveryCollectedTotal);
    return NextResponse.json({
      locked: false,
      deliveryToRider,
      partial: r.partialData,
      summary: { ...summary, discounts: r.periodDiscounts, expenses: r.totalExpenses, net, delivery: r.deliveryCollectedTotal },
      orderCount: r.periodOrderCount,
      ordersWithShift: r.periodOrdersWithShiftCount,
      withCost,
      withoutCost,
      products: r.products,
    }, { headers: NO_STORE });
  } catch (err) {
    console.error('[app/rentabilidad]', (err as Error).message);
    return NextResponse.json({ error: 'error_datos' }, { status: 500, headers: NO_STORE });
  }
}
