// Cambio de plan con suscripción paga (MP, tarjeta + cron, o re-suscripción con días pagos).
// GET  ?plan=go  → vista previa: cuánto se cobra hoy y cuánto/cuándo el próximo cobro (no cambia nada).
// POST {plan, cardToken?} → cobra la diferencia si corresponde (con el CVV que viene en cardToken) y cambia el plan. Reglas: lib/planProration.ts y lib/planChange.ts.
// Sin suscripción paga (prueba, sin plan) el cambio va por /api/subscriptions/choose-plan.

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSessionUser } from '@/lib/auth-server';
import { isPlanId } from '@/lib/plans';
import { PLAN_CHANGE_SELECT, previewPlanChange, applyPlanChange } from '@/lib/planChange';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function loadRestaurant(userId: string, sessionEmail: string | undefined) {
  const { data } = await supabase.from('restaurants').select(PLAN_CHANGE_SELECT).eq('user_id', userId).maybeSingle();
  if (!data) return null;
  // El email para buscar la tarjeta sale de la base (o de la sesión), nunca del body.
  return { ...data, owner_email: (data as any).owner_email || sessionEmail || null };
}

export async function GET(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });

    const plan = new URL(req.url).searchParams.get('plan');
    if (!isPlanId(plan)) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });

    const restaurant = await loadRestaurant(sessionUser.id, sessionUser.email ?? undefined);
    if (!restaurant) return NextResponse.json({ error: 'Restaurante no encontrado' }, { status: 404 });

    const p = await previewPlanChange(restaurant, plan);
    return NextResponse.json({
      kind: p.kind,
      reason: p.reason,
      isUpgrade: p.isUpgrade,
      amountToday: p.amountToday,
      daysRemaining: p.daysRemaining,
      currentPrice: p.currentPrice,
      newPrice: p.newPrice,
      nextChargeDate: p.nextChargeDate,
      // compatibilidad con la pantalla vieja
      proratedAmount: p.amountToday,
    });
  } catch {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });

    // cardToken: token de la tarjeta armado en el navegador con el código de seguridad (solo si hay diferencia a pagar)
    const { plan, cardToken } = await req.json().catch(() => ({}));
    if (!isPlanId(plan)) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });

    const restaurant = await loadRestaurant(sessionUser.id, sessionUser.email ?? undefined);
    if (!restaurant) return NextResponse.json({ error: 'Restaurante no encontrado' }, { status: 404 });
    if ((restaurant as any).subscription_plan === plan) return NextResponse.json({ error: 'Ya tenés ese plan' }, { status: 400 });

    const result = await applyPlanChange(supabase, restaurant, plan, { cardToken: typeof cardToken === 'string' ? cardToken : null });
    if (!result.ok) {
      return NextResponse.json({ error: result.message, code: result.code, message: result.message }, { status: result.status });
    }
    return NextResponse.json({
      success: true,
      plan: result.plan,
      isUpgrade: result.isUpgrade,
      amountToday: result.amountToday,
      charged: result.charged,
      pending: result.pending,
      daysRemaining: result.daysRemaining,
      newPrice: result.newPrice,
      nextChargeDate: result.nextChargeDate,
      // compatibilidad
      proratedAmount: result.amountToday,
      prorateCharged: result.charged,
    });
  } catch (err: any) {
    console.error('SERVER ERROR (change):', err?.message);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
