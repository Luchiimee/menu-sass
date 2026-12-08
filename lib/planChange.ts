// Cambio de plan con cobro (servidor). Lo usan /api/subscriptions/change (cambio directo) y save-card (volver a
// suscribirse eligiendo un plan más caro). Las reglas de cuánto se cobra están en lib/planProration.ts.
//
// Tres formas de estar pagando:
//   'preapproval'  suscripción de Mercado Pago (MP cobra solo cada mes). Próximo cobro: next_payment_date de MP.
//   'card'         tarjeta guardada y cobro por nuestro cron (active + mp_card_id). Próximo cobro: next_payment_date.
//   'resub'        canceló, le quedan días pagos y volvió a cargar tarjeta (cancelled + gracia futura + mp_card_id):
//                  el cron le cobra al vencer la gracia. Próximo cobro: grace_period_until.
//
// Cobro de la diferencia (solo si sube de plan y faltan más de 5 días):
//   aprobado            → plan nuevo, se anota en el historial.
//   rechazo de tarjeta  → NO cambia nada; se devuelve el motivo para el cliente.
//   falla nuestra       → plan nuevo igual; la diferencia queda pendiente (pending_prorate_*), el cron la reintenta
//                         y se avisa por mail a Snappy.

import { quotePlanChange, classifyChargeFailure, prorateReference, PRORATE_MAX_ATTEMPTS, type PlanChangeQuote } from '@/lib/planProration';
import { chargeAmount, resolveSavedCard, findApprovedPaymentByReference, getPreapproval, friendlyChargeError } from '@/lib/mercadopagoBilling';
import { getPlanAmount, isPlanId, type PlanId } from '@/lib/plans';
import { rowFromCronCharge, saveBillingPayment } from '@/lib/billingPayments';
import { sendAdminAlert } from '@/lib/email/adminAlert';

const MP_BASE = 'https://api.mercadopago.com';

export const PLAN_CHANGE_SELECT =
  'id, name, owner_email, subscription_plan, subscription_status, mp_preapproval_id, mp_customer_id, mp_card_id, card_brand, next_payment_date, grace_period_until, pending_prorate_amount';

export type BillingKind = 'preapproval' | 'card' | 'resub' | 'none';

export function billingKindOf(r: any, now: Date): BillingKind {
  const status = r?.subscription_status;
  if (r?.mp_preapproval_id && (status === 'active' || status === 'authorized')) return 'preapproval';
  if (r?.mp_card_id && status === 'active') return 'card';
  const graceFuture = !!r?.grace_period_until && new Date(r.grace_period_until).getTime() > now.getTime();
  if (r?.mp_card_id && status === 'cancelled' && graceFuture) return 'resub';
  return 'none';
}

type Billing = { kind: BillingKind; currentPrice: number; renewal: string | null; preapprovalAmountOk: boolean };

async function readBilling(r: any, now: Date): Promise<Billing> {
  const kind = billingKindOf(r, now);
  const listPrice = getPlanAmount(r?.subscription_plan);
  if (kind === 'preapproval') {
    const pre = await getPreapproval(r.mp_preapproval_id);
    const amount = Number(pre.ok ? pre.data?.auto_recurring?.transaction_amount : NaN);
    const next = pre.ok ? pre.data?.next_payment_date ?? null : null;
    return { kind, currentPrice: Number.isFinite(amount) && amount > 0 ? amount : listPrice, renewal: next, preapprovalAmountOk: pre.ok };
  }
  if (kind === 'card') return { kind, currentPrice: listPrice, renewal: r.next_payment_date ?? null, preapprovalAmountOk: true };
  if (kind === 'resub') return { kind, currentPrice: listPrice, renewal: r.grace_period_until ?? null, preapprovalAmountOk: true };
  return { kind, currentPrice: listPrice, renewal: null, preapprovalAmountOk: true };
}

export type PlanChangePreview = PlanChangeQuote & { kind: BillingKind; currentPrice: number; newPrice: number; nextChargeDate: string | null };

export async function previewPlanChange(r: any, newPlan: PlanId, now = new Date()): Promise<PlanChangePreview> {
  const b = await readBilling(r, now);
  const newPrice = getPlanAmount(newPlan);
  const q = quotePlanChange({ currentPrice: b.currentPrice, newPrice, renewal: b.renewal, now });
  return { ...q, kind: b.kind, currentPrice: b.currentPrice, newPrice, nextChargeDate: b.renewal };
}

export type PlanChangeResult =
  | { ok: true; plan: PlanId; isUpgrade: boolean; amountToday: number; charged: boolean; pending: boolean; daysRemaining: number; newPrice: number; nextChargeDate: string | null }
  | { ok: false; status: number; code: 'CARD_REJECTED' | 'MP_UPDATE_FAILED' | 'NO_BILLING' | 'INVALID_PLAN'; message: string };

// Cobra (si corresponde) y cambia el plan. `supabase` es el cliente con service role.
export async function applyPlanChange(supabase: any, r: any, newPlan: unknown, now = new Date()): Promise<PlanChangeResult> {
  if (!isPlanId(newPlan)) return { ok: false, status: 400, code: 'INVALID_PLAN', message: 'Plan inválido' };
  const b = await readBilling(r, now);
  if (b.kind === 'none') return { ok: false, status: 409, code: 'NO_BILLING', message: 'Para cambiar de plan primero cargá una tarjeta.' };

  const newPrice = getPlanAmount(newPlan);
  const q = quotePlanChange({ currentPrice: b.currentPrice, newPrice, renewal: b.renewal, now });

  let charged = false;
  let pending = false;
  let ourError = '';
  const ref = prorateReference(r.id, newPlan, b.renewal);

  if (q.amountToday > 0) {
    const card = await resolveSavedCard(r);
    if (!card) {
      pending = true;
      ourError = 'no se encontró la tarjeta guardada';
    } else {
      const res = await chargeAmount({
        customerId: card.customerId, cardId: card.cardId, cardBrand: card.brand, amount: q.amountToday,
        payerEmail: r.owner_email, description: `Snappy - Cambio a Plan ${newPlan.toUpperCase()} (${q.daysRemaining} días) - ${r.name ?? ''}`,
        idempotencyKey: `${ref}-a0`, externalReference: ref,
      });
      if (res.outcome === 'approved') {
        charged = true;
        await saveBillingPayment(supabase, rowFromCronCharge({ restaurantId: r.id, paymentId: res.paymentId, plan: newPlan, amount: q.amountToday, source: 'prorate' }, now));
      } else if (classifyChargeFailure(res.outcome, res.detail) === 'card') {
        console.error(`[plan-change] code=CARD_REJECTED restaurant=${r.id} detail=${String(res.detail).slice(0, 80)}`);
        return { ok: false, status: 402, code: 'CARD_REJECTED', message: friendlyChargeError(res.detail) };
      } else {
        pending = true;
        ourError = String(res.detail ?? res.outcome).slice(0, 200);
      }
    }
  }

  // Suscripción de MP: el monto mensual nuevo se fija en el preapproval.
  if (b.kind === 'preapproval') {
    let putOk = false;
    try {
      const put = await fetch(`${MP_BASE}/preapproval/${r.mp_preapproval_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}` },
        body: JSON.stringify({ auto_recurring: { transaction_amount: newPrice } }),
      });
      putOk = put.ok;
    } catch { putOk = false; }
    if (!putOk) {
      if (!charged && !pending) {
        // No se cobró nada: no cambiamos nada y que pruebe de nuevo.
        return { ok: false, status: 502, code: 'MP_UPDATE_FAILED', message: 'No pudimos actualizar tu suscripción en Mercado Pago. Intentá de nuevo en unos minutos.' };
      }
      await sendAdminAlert(`Actualizar monto de suscripción a mano: ${r.name ?? r.id}`, [
        `El local ${r.name ?? ''} (${r.id}) cambió a ${newPlan.toUpperCase()} ${charged ? 'y se cobró la diferencia' : 'con la diferencia pendiente'},`,
        `pero Mercado Pago no aceptó el monto mensual nuevo (${newPrice}) en su suscripción ${r.mp_preapproval_id}.`,
        'Hay que actualizarlo a mano en Mercado Pago, si no el próximo mes se cobra el precio viejo.',
      ]);
    }
  }

  const update: Record<string, unknown> = { subscription_plan: newPlan };
  if (pending) {
    update.pending_prorate_amount = q.amountToday;
    update.pending_prorate_plan = newPlan;
    update.pending_prorate_ref = ref;
    update.pending_prorate_attempts = 0;
    update.pending_prorate_at = now.toISOString();
  } else if (r.pending_prorate_amount && q.isUpgrade === false) {
    // Bajó de plan con una diferencia pendiente de una subida anterior: ya no corresponde cobrarla.
    update.pending_prorate_amount = null;
    update.pending_prorate_plan = null;
    update.pending_prorate_ref = null;
    update.pending_prorate_attempts = 0;
    update.pending_prorate_at = null;
  }
  const { error } = await supabase.from('restaurants').update(update).eq('id', r.id);
  if (error) console.error(`[plan-change] code=DB_UPDATE_FAILED restaurant=${r.id} charged=${charged}`);

  if (pending) {
    console.error(`[plan-change] code=PRORATE_PENDING restaurant=${r.id} amount=${q.amountToday}`);
    await sendAdminAlert(`Diferencia de plan pendiente: ${r.name ?? r.id}`, [
      `El local ${r.name ?? ''} (${r.id}) subió a ${newPlan.toUpperCase()}. No pudimos cobrar la diferencia de $${q.amountToday} por un error nuestro:`,
      ourError || 'sin detalle',
      `El plan ya cambió. El cron lo reintenta una vez por día (hasta ${PRORATE_MAX_ATTEMPTS} veces).`,
    ]);
  }

  return { ok: true, plan: newPlan, isUpgrade: q.isUpgrade, amountToday: q.amountToday, charged, pending, daysRemaining: q.daysRemaining, newPrice, nextChargeDate: b.renewal };
}

// Cron: reintenta las diferencias pendientes. Antes de cada intento busca en MP si ese cobro ya salió.
export async function retryPendingProrates(supabase: any, now = new Date()): Promise<{ retried: number; charged: number; failed: number; gaveUp: number }> {
  const out = { retried: 0, charged: 0, failed: 0, gaveUp: 0 };
  const { data, error } = await supabase
    .from('restaurants')
    .select('id, name, owner_email, mp_customer_id, mp_card_id, card_brand, pending_prorate_amount, pending_prorate_plan, pending_prorate_ref, pending_prorate_attempts')
    .gt('pending_prorate_amount', 0)
    .lt('pending_prorate_attempts', PRORATE_MAX_ATTEMPTS);
  if (error) { console.error('[cron/prorate] code=QUERY_FAILED', error.message); return out; }

  const clear = { pending_prorate_amount: null, pending_prorate_plan: null, pending_prorate_ref: null, pending_prorate_attempts: 0, pending_prorate_at: null };

  for (const r of data ?? []) {
    out.retried++;
    const ref: string = r.pending_prorate_ref || `prorate-${r.id}-sin-ref`;
    const amount = Number(r.pending_prorate_amount);

    const already = await findApprovedPaymentByReference(ref);
    if (already?.found) {
      await supabase.from('restaurants').update(clear).eq('id', r.id);
      await saveBillingPayment(supabase, rowFromCronCharge({ restaurantId: r.id, paymentId: already.paymentId!, plan: r.pending_prorate_plan, amount, source: 'prorate' }, now));
      out.charged++;
      continue;
    }
    if (already === null) { out.failed++; continue; } // no pudimos consultar: no cobramos a ciegas, mañana de nuevo

    const attempt = (r.pending_prorate_attempts ?? 0) + 1;
    const card = await resolveSavedCard(r);
    const res = card
      ? await chargeAmount({
          customerId: card.customerId, cardId: card.cardId, cardBrand: card.brand, amount,
          payerEmail: r.owner_email, description: `Snappy - Diferencia Plan ${String(r.pending_prorate_plan ?? '').toUpperCase()} - ${r.name ?? ''}`,
          idempotencyKey: `${ref}-a${attempt}`, externalReference: ref,
        })
      : { outcome: 'error' as const, detail: 'sin tarjeta guardada' };

    if (res.outcome === 'approved') {
      await supabase.from('restaurants').update(clear).eq('id', r.id);
      await saveBillingPayment(supabase, rowFromCronCharge({ restaurantId: r.id, paymentId: res.paymentId, plan: r.pending_prorate_plan, amount, source: 'prorate' }, now));
      out.charged++;
      continue;
    }

    out.failed++;
    await supabase.from('restaurants').update({ pending_prorate_attempts: attempt }).eq('id', r.id);
    if (attempt >= PRORATE_MAX_ATTEMPTS) {
      out.gaveUp++;
      await sendAdminAlert(`Diferencia de plan sin cobrar: ${r.name ?? r.id}`, [
        `Después de ${attempt} intentos no se pudo cobrar la diferencia de $${amount} del local ${r.name ?? ''} (${r.id}).`,
        `Último error: ${String((res as any).detail ?? res.outcome).slice(0, 200)}`,
        'Ya no se reintenta solo. Cobralo a mano o dejalo pasar (borrá pending_prorate_amount).',
      ]);
    }
  }
  return out;
}
