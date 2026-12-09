// Control de plan del lado del servidor para API routes.
//
// Misma intención que app/dashboard/layout.tsx:125-138 (que todavía usa la cuenta vieja con
// Math.ceil: se migra a lib/trial en otro paso):
//   - prueba vencida: status 'trialing' y la prueba terminó a las 00:00 hora Argentina del
//     día 15 desde created_at (regla única en lib/trial.ts); un local con tarjeta guardada
//     (mp_card_id) Y trial_ends_at, o sea con el cobro programado, no se bloquea: espera al cron;
//   - 'paused' o 'cancelled';
//   - la ventana de gracia (grace_period_until futura) nunca bloquea;
//   - los admins (ADMIN_EMAILS) no se bloquean por estado, pero SÍ por plan
//     (igual que /dashboard/pagos: "sin excepción para admins").

import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isPlanId, type PlanId } from '@/lib/plans';
import { isAdminEmail } from '@/lib/access';
import { isTrialBlocking } from '@/lib/trial';
import { trialBaseDate } from '@/lib/trialBase';
import { inPaymentGrace } from '@/lib/paymentGrace';

export type PlanAccessResult =
  | { ok: true; restaurant: { id: string; plan: PlanId } }
  | { ok: false; status: 403 | 404 | 500; reason: 'no_restaurant' | 'plan' | 'trial_expired' | 'paused' | 'cancelled' | 'error' };

export async function requirePlan(userId: string, allowedPlans: PlanId[]): Promise<PlanAccessResult> {
  const { data: rest, error } = await getSupabaseAdmin()
    .from('restaurants')
    .select('id, subscription_plan, subscription_status, created_at, grace_period_until, payment_grace_until, owner_email, mp_card_id, mp_preapproval_id, trial_ends_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('[planAccess] error leyendo restaurante:', error.message);
    return { ok: false, status: 500, reason: 'error' };
  }
  if (!rest) return { ok: false, status: 404, reason: 'no_restaurant' };

  const plan = rest.subscription_plan;
  if (!isPlanId(plan) || !allowedPlans.includes(plan)) {
    return { ok: false, status: 403, reason: 'plan' };
  }

  const inGrace = !!rest.grace_period_until && new Date(rest.grace_period_until) > new Date();
  const isAdmin = isAdminEmail(rest.owner_email);

  if (!inGrace && !isAdmin) {
    const status = rest.subscription_status;
    // Cobro fallido con gracia vigente (lib/paymentGrace): sigue funcionando unos días
    if (status === 'paused' && !inPaymentGrace(rest, new Date())) return { ok: false, status: 403, reason: 'paused' };
    if (status === 'cancelled') return { ok: false, status: 403, reason: 'cancelled' };
    // La prueba cuenta desde el registro (lib/trialBase); solo se lee el perfil si hace falta
    let baseDate: Date | null = rest.created_at ? new Date(rest.created_at) : null;
    if (status === 'trialing') {
      const { data: prof } = await getSupabaseAdmin().from('profiles').select('created_at').eq('id', userId).maybeSingle();
      baseDate = trialBaseDate(prof?.created_at, rest.created_at);
    }
    if (isTrialBlocking({ status, createdAt: baseDate, mpCardId: rest.mp_card_id || rest.mp_preapproval_id, trialEndsAt: rest.trial_ends_at, now: new Date() })) {
      return { ok: false, status: 403, reason: 'trial_expired' };
    }
  }

  return { ok: true, restaurant: { id: rest.id, plan } };
}
