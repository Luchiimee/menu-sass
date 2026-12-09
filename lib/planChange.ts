// Cambio de plan con cobro (servidor). Lo usan /api/subscriptions/change (cambio directo), save-card (volver a
// suscribirse eligiendo un plan más caro) y settle-prorate (pagar una diferencia pendiente).
// Las reglas de cuánto se cobra están en lib/planProration.ts.
//
// Formas de estar pagando:
//   'preapproval'        suscripción de MP activa (MP cobra solo cada mes). Próximo cobro: next_payment_date de MP.
//   'trial_preapproval'  en prueba con la suscripción de MP ya creada (primer cobro al terminar la prueba): cambiar de
//                        plan no cobra nada, solo ajusta el monto de la suscripción.
//   'card' / 'resub'     tarjeta guardada para el cron (modelo viejo, se va dejando de usar).
//
// La DIFERENCIA al subir de plan es un cobro único: Mercado Pago exige el código de seguridad (CVV), así que se cobra
// con un token armado en el navegador en ese momento (cardToken). Resultado:
//   aprobado            → plan nuevo, se anota en el historial.
//   rechazo de tarjeta  → NO cambia nada; se devuelve el motivo para el cliente.
//   falla nuestra       → plan nuevo igual; la diferencia queda pendiente (pending_prorate_*), se avisa por mail a
//                         Snappy y el cliente la paga después desde Mi plan (settlePendingProrate, otra vez con CVV).

import { quotePlanChange, classifyChargeFailure, prorateReference, type PlanChangeQuote } from '@/lib/planProration';
import { chargeAmount, resolveSavedCard, findApprovedPaymentByReference, getPreapproval, friendlyChargeError } from '@/lib/mercadopagoBilling';
import { getPlanAmount, isPlanId, type PlanId } from '@/lib/plans';
import { rowFromCronCharge, saveBillingPayment } from '@/lib/billingPayments';
import { sendAdminAlert } from '@/lib/email/adminAlert';

const MP_BASE = 'https://api.mercadopago.com';

export const PLAN_CHANGE_SELECT =
  'id, name, owner_email, subscription_plan, subscription_status, mp_preapproval_id, mp_customer_id, mp_card_id, card_brand, next_payment_date, grace_period_until, trial_ends_at, pending_prorate_amount, pending_prorate_plan, pending_prorate_ref';

export type BillingKind = 'preapproval' | 'trial_preapproval' | 'card' | 'resub' | 'none';

export function billingKindOf(r: any, now: Date): BillingKind {
  const status = r?.subscription_status;
  if (r?.mp_preapproval_id && (status === 'active' || status === 'authorized')) return 'preapproval';
  if (r?.mp_preapproval_id && status === 'trialing') return 'trial_preapproval';
  if (r?.mp_card_id && status === 'active') return 'card';
  const graceFuture = !!r?.grace_period_until && new Date(r.grace_period_until).getTime() > now.getTime();
  if (r?.mp_card_id && status === 'cancelled' && graceFuture) return 'resub';
  return 'none';
}

type Billing = { kind: BillingKind; currentPrice: number; renewal: string | null };

async function readBilling(r: any, now: Date): Promise<Billing> {
  const kind = billingKindOf(r, now);
  const listPrice = getPlanAmount(r?.subscription_plan);
  if (kind === 'preapproval') {
    const pre = await getPreapproval(r.mp_preapproval_id);
    const amount = Number(pre.ok ? pre.data?.auto_recurring?.transaction_amount : NaN);
    const next = pre.ok ? pre.data?.next_payment_date ?? null : null;
    return { kind, currentPrice: Number.isFinite(amount) && amount > 0 ? amount : listPrice, renewal: next ?? r.next_payment_date ?? null };
  }
  if (kind === 'trial_preapproval') return { kind, currentPrice: listPrice, renewal: r.trial_ends_at ?? null };
  if (kind === 'card') return { kind, currentPrice: listPrice, renewal: r.next_payment_date ?? null };
  if (kind === 'resub') return { kind, currentPrice: listPrice, renewal: r.grace_period_until ?? null };
  return { kind, currentPrice: listPrice, renewal: null };
}

function quoteFor(b: Billing, newPrice: number, now: Date): PlanChangeQuote {
  const q = quotePlanChange({ currentPrice: b.currentPrice, newPrice, renewal: b.renewal, now });
  // En la prueba no se paga nada todavía: cambiar de plan solo cambia el monto del primer cobro.
  if (b.kind === 'trial_preapproval') return { ...q, amountToday: 0, reason: q.isUpgrade ? 'near_renewal' : q.reason };
  return q;
}

export type PlanChangePreview = PlanChangeQuote & { kind: BillingKind; currentPrice: number; newPrice: number; nextChargeDate: string | null };

export async function previewPlanChange(r: any, newPlan: PlanId, now = new Date()): Promise<PlanChangePreview> {
  const b = await readBilling(r, now);
  const newPrice = getPlanAmount(newPlan);
  const q = quoteFor(b, newPrice, now);
  return { ...q, kind: b.kind, currentPrice: b.currentPrice, newPrice, nextChargeDate: b.renewal };
}

export type PlanChangeResult =
  | { ok: true; plan: PlanId; isUpgrade: boolean; amountToday: number; charged: boolean; pending: boolean; daysRemaining: number; newPrice: number; nextChargeDate: string | null }
  | { ok: false; status: number; code: 'CARD_REJECTED' | 'CVV_REQUIRED' | 'MP_UPDATE_FAILED' | 'NO_BILLING' | 'INVALID_PLAN'; message: string };

type ChargeOutcome = { kind: 'approved'; paymentId: string } | { kind: 'card'; message: string } | { kind: 'ours'; detail: string };

// Cobro único de una diferencia con el token del navegador (con CVV). Misma referencia → MP no lo repite.
async function chargeDifference(r: any, amount: number, ref: string, cardToken: string, description: string, attempt = 0): Promise<ChargeOutcome> {
  const saved = await resolveSavedCard(r).catch(() => null);
  const res = await chargeAmount({
    customerId: saved?.customerId ?? null, cardId: null, cardBrand: null, amount,
    payerEmail: r.owner_email, description, idempotencyKey: `${ref}-a${attempt}`, externalReference: ref, cardToken,
  });
  if (res.outcome === 'approved') return { kind: 'approved', paymentId: String(res.paymentId) };
  if (classifyChargeFailure(res.outcome, res.detail) === 'card') return { kind: 'card', message: friendlyChargeError(res.detail) };
  return { kind: 'ours', detail: String(res.detail ?? res.outcome).slice(0, 200) };
}

async function updatePreapprovalAmount(preapprovalId: string, amount: number): Promise<boolean> {
  try {
    const put = await fetch(`${MP_BASE}/preapproval/${preapprovalId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}` },
      body: JSON.stringify({ auto_recurring: { transaction_amount: amount } }),
    });
    return put.ok;
  } catch {
    return false;
  }
}

// Cobra (si corresponde) y cambia el plan. `supabase` es el cliente con service role.
export async function applyPlanChange(
  supabase: any, r: any, newPlan: unknown, opts: { cardToken?: string | null } = {}, now = new Date(),
): Promise<PlanChangeResult> {
  if (!isPlanId(newPlan)) return { ok: false, status: 400, code: 'INVALID_PLAN', message: 'Plan inválido' };
  const b = await readBilling(r, now);
  if (b.kind === 'none') return { ok: false, status: 409, code: 'NO_BILLING', message: 'Para cambiar de plan primero cargá una tarjeta.' };

  const newPrice = getPlanAmount(newPlan);
  const q = quoteFor(b, newPrice, now);

  let charged = false;
  let pending = false;
  let ourError = '';
  const ref = prorateReference(r.id, newPlan, b.renewal);

  if (q.amountToday > 0) {
    if (!opts.cardToken) {
      return { ok: false, status: 400, code: 'CVV_REQUIRED', message: 'Ingresá el código de seguridad de tu tarjeta para pagar la diferencia.' };
    }
    const c = await chargeDifference(r, q.amountToday, ref, opts.cardToken,
      `Snappy - Cambio a Plan ${newPlan.toUpperCase()} (${q.daysRemaining} días) - ${r.name ?? ''}`);
    if (c.kind === 'approved') {
      charged = true;
      await saveBillingPayment(supabase, rowFromCronCharge({ restaurantId: r.id, paymentId: c.paymentId, plan: newPlan, amount: q.amountToday, source: 'prorate' }, now));
    } else if (c.kind === 'card') {
      console.error(`[plan-change] code=CARD_REJECTED restaurant=${r.id}`);
      return { ok: false, status: 402, code: 'CARD_REJECTED', message: c.message };
    } else {
      pending = true;
      ourError = c.detail;
    }
  }

  // Suscripción de MP: el monto mensual nuevo se fija en la suscripción.
  if (b.kind === 'preapproval' || b.kind === 'trial_preapproval') {
    const putOk = await updatePreapprovalAmount(r.mp_preapproval_id, newPrice);
    if (!putOk) {
      if (!charged && !pending) {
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
  } else if (r.pending_prorate_amount && !q.isUpgrade) {
    // Bajó de plan con una diferencia pendiente de una subida anterior: ya no corresponde cobrarla.
    Object.assign(update, CLEAR_PENDING);
  }
  const { error } = await supabase.from('restaurants').update(update).eq('id', r.id);
  if (error) console.error(`[plan-change] code=DB_UPDATE_FAILED restaurant=${r.id} charged=${charged}`);

  if (pending) {
    console.error(`[plan-change] code=PRORATE_PENDING restaurant=${r.id} amount=${q.amountToday}`);
    await sendAdminAlert(`Diferencia de plan pendiente: ${r.name ?? r.id}`, [
      `El local ${r.name ?? ''} (${r.id}) subió a ${newPlan.toUpperCase()}. No pudimos cobrar la diferencia de $${q.amountToday} por un error nuestro:`,
      ourError || 'sin detalle',
      'El plan ya cambió. El cliente ve un aviso en Mi plan para pagarla con su código de seguridad.',
    ]);
  }

  return { ok: true, plan: newPlan, isUpgrade: q.isUpgrade, amountToday: q.amountToday, charged, pending, daysRemaining: q.daysRemaining, newPrice, nextChargeDate: b.renewal };
}

export const CLEAR_PENDING = {
  pending_prorate_amount: null, pending_prorate_plan: null, pending_prorate_ref: null, pending_prorate_attempts: 0, pending_prorate_at: null,
};

export type SettleResult =
  | { ok: true; amount: number; alreadyPaid: boolean }
  | { ok: false; status: number; code: 'NOTHING_PENDING' | 'CVV_REQUIRED' | 'CARD_REJECTED' | 'CHARGE_FAILED'; message: string };

// El cliente paga desde Mi plan una diferencia que quedó pendiente. Antes se fija si ya se cobró (misma referencia).
export async function settlePendingProrate(supabase: any, r: any, cardToken: string | null | undefined, now = new Date()): Promise<SettleResult> {
  const amount = Number(r?.pending_prorate_amount);
  if (!(amount > 0)) return { ok: false, status: 400, code: 'NOTHING_PENDING', message: 'No tenés diferencias pendientes.' };
  const ref: string = r.pending_prorate_ref || `prorate-${r.id}-pendiente`;

  const already = await findApprovedPaymentByReference(ref);
  if (already?.found) {
    await supabase.from('restaurants').update(CLEAR_PENDING).eq('id', r.id);
    await saveBillingPayment(supabase, rowFromCronCharge({ restaurantId: r.id, paymentId: already.paymentId!, plan: r.pending_prorate_plan, amount, source: 'prorate' }, now));
    return { ok: true, amount, alreadyPaid: true };
  }
  if (!cardToken) return { ok: false, status: 400, code: 'CVV_REQUIRED', message: 'Ingresá el código de seguridad de tu tarjeta.' };

  const attempt = (r.pending_prorate_attempts ?? 0) + 1;
  await supabase.from('restaurants').update({ pending_prorate_attempts: attempt }).eq('id', r.id);
  const c = await chargeDifference(r, amount, ref, cardToken,
    `Snappy - Diferencia Plan ${String(r.pending_prorate_plan ?? '').toUpperCase()} - ${r.name ?? ''}`, attempt);
  if (c.kind === 'approved') {
    await supabase.from('restaurants').update(CLEAR_PENDING).eq('id', r.id);
    await saveBillingPayment(supabase, rowFromCronCharge({ restaurantId: r.id, paymentId: c.paymentId, plan: r.pending_prorate_plan, amount, source: 'prorate' }, now));
    return { ok: true, amount, alreadyPaid: false };
  }
  if (c.kind === 'card') return { ok: false, status: 402, code: 'CARD_REJECTED', message: c.message };
  console.error(`[settle-prorate] code=CHARGE_FAILED restaurant=${r.id} detail=${c.detail}`);
  return { ok: false, status: 502, code: 'CHARGE_FAILED', message: 'No pudimos procesar el pago. Probá de nuevo en unos minutos.' };
}
