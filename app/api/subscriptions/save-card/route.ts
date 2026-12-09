import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSessionUser } from '@/lib/auth-server';
import { createSubscription, friendlyChargeError, cancelPreapproval, getPreapproval } from '@/lib/mercadopagoBilling';
import { releasePreapproval, releaseLogLine } from '@/lib/preapprovalRelease';
import crypto from 'crypto';
import { trialExpiresAt, firstChargeDate } from '@/lib/trial';
import { trialBaseDate } from '@/lib/trialBase';
import { sendEmail } from '@/lib/email/send';
import { chooseThanksMode } from '@/lib/email/thanks';
import { sendThanks, emailLogThanksDb } from '@/lib/email/thanksRun';
import { PLAN_CHANGE_SELECT, applyPlanChange } from '@/lib/planChange';
import { isPlanId } from '@/lib/plans';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const MP_BASE = 'https://api.mercadopago.com';

const mpHeaders = (idempotencyKey?: string): Record<string, string> => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}`,
  ...(idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : {}),
});

async function getOrCreateCustomer(
  email: string,
  existingCustomerId: string | null,
  firstName: string
): Promise<string> {
  if (existingCustomerId) return existingCustomerId;

  const search = await fetch(
    `${MP_BASE}/v1/customers/search?email=${encodeURIComponent(email)}`,
    { headers: mpHeaders() }
  );
  const searchData = await search.json();
  if (searchData.results?.length > 0) return searchData.results[0].id;

  const create = await fetch(`${MP_BASE}/v1/customers`, {
    method: 'POST',
    headers: mpHeaders(crypto.randomUUID()),
    body: JSON.stringify({ email, first_name: firstName }),
  });
  const customer = await create.json();
  if (!create.ok) throw new Error(customer.message || 'Error al crear customer en MP');
  return customer.id;
}

// Mail de agradecimiento al cargar la tarjeta. Es best-effort: NADA de lo que pase acá cambia lo que
// save-card guarda, cobra ni responde. Todo el armado (variante, fecha) está dentro del try/catch,
// sendThanks nunca lanza y espera como máximo ~3 s. Los logs llevan un código corto y restaurant.id.
async function thanksAfterSave(i: {
  restaurantId: string;
  ownerEmail: string | null;
  name: string | null;
  reactivated: boolean; // true solo con el cobro de la reactivación ya aprobado
  statusBefore: string | null;
  createdAt: string | null;
  trialEndsAt: string | null;
  plan: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
}): Promise<void> {
  try {
    const mode = i.reactivated
      ? 'reactivation'
      : chooseThanksMode({ status: i.statusBefore, createdAt: i.createdAt, trialEndsAt: i.trialEndsAt, now: new Date() });
    if (!mode) return; // p. ej. un local ya activo: no corresponde el gracias

    await sendThanks({
      db: emailLogThanksDb(supabase),
      send: (msg) => sendEmail(msg, { timeoutMs: 2500 }),
      restaurant: { id: i.restaurantId, owner_email: i.ownerEmail, name: i.name },
      mode,
      plan: i.plan,
      cardBrand: i.cardBrand,
      cardLast4: i.cardLast4,
      firstChargeDate: mode === 'trial' ? firstChargeDate(i.createdAt, i.trialEndsAt) : null,
      maxMs: 3000,
    });
  } catch {
    console.error(`[thanks] code=THANKS_CALL_ERROR restaurant=${i.restaurantId}`);
  }
}

// La tarjeta de la suscripción la maneja Mercado Pago y no siempre queda en la lista de tarjetas del cliente. Con un
// segundo token de la misma tarjeta (saveCardToken) se la guarda también ahí: así, al subir de plan, la diferencia se
// paga pidiendo solo el código de seguridad. Solo para cobros únicos con CVV: NO se pone en mp_card_id (eso haría que
// el cron la cobre). Best-effort: si falla, al subir de plan se pide la tarjeta completa.
async function keepCardForOneOffs(customerId: string, saveCardToken: unknown): Promise<void> {
  if (typeof saveCardToken !== 'string' || !saveCardToken) return;
  try {
    const oldRes = await fetch(`${MP_BASE}/v1/customers/${customerId}/cards`, { headers: mpHeaders() });
    const old = await oldRes.json().catch(() => []);
    if (Array.isArray(old)) {
      await Promise.all(old.map((c: any) =>
        fetch(`${MP_BASE}/v1/customers/${customerId}/cards/${c.id}`, { method: 'DELETE', headers: mpHeaders() }).catch(() => null)
      ));
    }
    const res = await fetch(`${MP_BASE}/v1/customers/${customerId}/cards`, {
      method: 'POST', headers: mpHeaders(crypto.randomUUID()), body: JSON.stringify({ token: saveCardToken }),
    });
    if (!res.ok) console.error(`save-card — code=KEEP_CARD_FAILED http=${res.status}`);
  } catch {
    console.error('save-card — code=KEEP_CARD_ERROR');
  }
}

export async function POST(req: Request) {
  try {
    // 1. Autenticación
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    const userId = sessionUser.id;

    // 2. Body
    // prorateToken: segundo token de la misma tarjeta (con CVV) para pagar la diferencia al volver con un plan más caro
    // saveCardToken: tercer token, para dejar la tarjeta guardada en el cliente de MP (keepCardForOneOffs)
    const { token, paymentMethodId, email, planId, cardLast4, prorateToken, saveCardToken } = await req.json();
    // Últimos 4 de la tarjeta recién cargada (los manda el formulario, solo para mostrarlos en el panel): 4 dígitos o nada.
    const typedLast4: string = typeof cardLast4 === 'string' && /^\d{4}$/.test(cardLast4) ? cardLast4 : '';
    if (!token || !email) {
      return NextResponse.json(
        { error: 'Faltan datos: token y email son requeridos' },
        { status: 400 }
      );
    }

    // Obtener restaurant y perfil en paralelo
    const [{ data: restaurant, error: restError }, { data: profile }] = await Promise.all([
      supabase
        .from('restaurants')
        .select('id, created_at, mp_customer_id, mp_preapproval_id, subscription_status, subscription_plan, trial_ends_at, grace_period_until, next_payment_date, owner_email, name')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select('first_name, created_at')
        .eq('id', userId)
        .maybeSingle(),
    ]);

    if (restError || !restaurant) {
      return NextResponse.json({ error: 'Restaurante no encontrado' }, { status: 404 });
    }

    // La prueba cuenta desde el registro (lib/trialBase): la más antigua entre el perfil y el local
    const trialBase = trialBaseDate(profile?.created_at, restaurant.created_at, sessionUser.created_at)?.toISOString() ?? null;

    // 3. Grace period — solo informativo; en ningún caso cobramos aquí
    const now = new Date();
    const inGrace =
      !!restaurant.grace_period_until &&
      new Date(restaurant.grace_period_until) > now;

    // 4. Obtener o crear customer en MP
    const customerId = await getOrCreateCustomer(
      email,
      restaurant.mp_customer_id ?? null,
      profile?.first_name ?? ''
    );

    // 4.a VOLVER A SUSCRIBIRSE con días pagos: canceló pero su período sigue vigente (gracia futura). No se cobra
    // ahora (ya pagó hasta esa fecha): se crea la suscripción de MP con el primer cobro al vencer la gracia (paso 5).
    // Si elige un plan más caro, la diferencia va por lib/planChange con el segundo token (prorateToken).
    const resubscribe = restaurant.subscription_status === 'cancelled' && inGrace;

    // 4.b REACTIVACIÓN: si estaba pausada/cancelada, autorizamos la suscripción
    // con el token del navegador (que SÍ trae el CVV que MP exige). El token es
    // de un solo uso, así que va directo al preapproval — NO lo gastamos guardando
    // la tarjeta aparte. MP guarda la tarjeta y maneja los cobros mensuales solo.
    if (!resubscribe && (restaurant.subscription_status === 'cancelled' || restaurant.subscription_status === 'paused')) {
      const effectivePlan = planId || restaurant.subscription_plan;

      // Limpiar tarjetas viejas del customer antes de asociar la nueva
      const oldCardsRes = await fetch(`${MP_BASE}/v1/customers/${customerId}/cards`, { headers: mpHeaders() });
      const oldCards = await oldCardsRes.json().catch(() => []);
      if (Array.isArray(oldCards)) {
        await Promise.all(oldCards.map((c: any) =>
          fetch(`${MP_BASE}/v1/customers/${customerId}/cards/${c.id}`, { method: 'DELETE', headers: mpHeaders() })
        ));
      }

      const result = await createSubscription({
        cardTokenId: token,
        plan:        effectivePlan,
        payerEmail:  email,
        userId,
      });

      if (result.outcome === 'approved') {
        await keepCardForOneOffs(customerId, saveCardToken);
        // Traer la tarjeta que MP asoció, para mostrarla en el dashboard
        let last4 = '';
        let brand = '';
        try {
          const cr = await fetch(`${MP_BASE}/v1/customers/${customerId}/cards`, { headers: mpHeaders() });
          const cards = await cr.json();
          if (Array.isArray(cards) && cards[0]) {
            last4 = cards[0].last_four_digits ?? '';
            brand = cards[0].payment_method?.id ?? '';
          }
        } catch { /* display best-effort */ }
        // La suscripción guarda la tarjeta por su cuenta: el listado del cliente puede estar vacío o traer una tarjeta
        // vieja. Los 4 dígitos de la tarjeta que se acaba de cargar mandan sobre lo que haya en ese listado.
        if (typedLast4) {
          if (typedLast4 !== last4) brand = paymentMethodId ?? '';
          last4 = typedLast4;
        }

        // next_payment_date en null → el cron NO los recobra (MP maneja lo recurrente)
        const { error: reactivationUpdateError } = await supabase.from('restaurants').update({
          subscription_status: 'active',
          mp_preapproval_id:   result.preapprovalId,
          mp_customer_id:      customerId,
          card_last_four:      last4,
          card_brand:          brand,
          next_payment_date:   null,
          last_charge_error:    null,
          last_charge_error_at: null,
          payment_grace_until:  null,
        }).eq('user_id', userId);

        // Gracias: solo con el cobro aprobado y la tarjeta guardada. No cambia la respuesta.
        if (!reactivationUpdateError) {
          await thanksAfterSave({
            restaurantId: restaurant.id, ownerEmail: restaurant.owner_email, name: restaurant.name,
            reactivated: true, statusBefore: restaurant.subscription_status,
            createdAt: trialBase, trialEndsAt: restaurant.trial_ends_at,
            plan: effectivePlan, cardBrand: brand, cardLast4: last4,
          });
        }

        return NextResponse.json({ success: true, charged: true, card_last_four: last4, card_brand: brand });
      }

      console.error(`save-card — reactivación (preapproval) ${result.outcome}:`, result.detail);
      await supabase.from('restaurants').update({
        subscription_status: 'paused',
        last_charge_error:    String(result.detail ?? result.outcome).slice(0, 300),
        last_charge_error_at: new Date().toISOString(),
      }).eq('user_id', userId);

      return NextResponse.json({
        success: true,
        charged: false,
        chargeError: result.outcome === 'rejected'
          ? friendlyChargeError(result.detail)
          : 'Hubo un problema al procesar el pago. Volvé a intentar en unos minutos.',
        rawDetail: result.detail,
        reason: result.outcome,
      });
    }

    // 5. PRUEBA o VOLVER A SUSCRIBIRSE: se crea la SUSCRIPCIÓN de Mercado Pago (débito automático) con el token del
    // navegador, que trae el CVV, y el primer cobro el día que termina la prueba (o el período ya pagado). Desde ahí
    // Mercado Pago cobra solo cada mes, sin pedir el CVV. (Antes se guardaba la tarjeta para que la cobrara nuestro
    // cron, pero un cobro a tarjeta guardada sin CVV Mercado Pago lo puede rechazar: security_code_id.)
    // CAMBIAR TARJETA con la suscripción al día: la suscripción nueva arranca en el próximo cobro de la actual (nunca
    // cobra ahora, que sería pagar dos veces el mismo mes).
    const updatingCard = restaurant.subscription_status === 'active' || restaurant.subscription_status === 'authorized';
    let startDate: string | null;
    if (updatingCard) {
      let next: string | null = null;
      if (restaurant.mp_preapproval_id) {
        const pre = await getPreapproval(restaurant.mp_preapproval_id);
        next = pre.ok ? (pre.data?.next_payment_date ?? null) : null;
      }
      startDate = next ?? restaurant.next_payment_date ?? null;
      if (!startDate || new Date(startDate).getTime() <= Date.now() + 60_000) {
        console.error(`save-card — code=NEXT_CHARGE_UNKNOWN restaurant=${restaurant.id}`);
        return NextResponse.json(
          { error: 'No pudimos leer la fecha de tu próximo cobro. Probá de nuevo en unos minutos o escribinos por WhatsApp.' },
          { status: 409 },
        );
      }
    } else if (resubscribe) {
      startDate = restaurant.grace_period_until;
    } else if (inGrace) {
      // Usuarios migrados en gracia: el primer cobro al vencer la gracia
      startDate = restaurant.grace_period_until;
    } else {
      // Fin de la prueba (lib/trial: 00:00 hora Argentina del día 15 desde la base); si ya estaba guardado, se respeta
      startDate = restaurant.trial_ends_at ?? trialExpiresAt(trialBase)?.toISOString() ?? null;
    }
    const startsLater = !!startDate && new Date(startDate).getTime() > Date.now() + 60_000;

    // Plan elegido. Al volver a suscribirse, la suscripción se crea con el plan que ya tenía pagado y, si eligió otro,
    // el cambio (con la diferencia de los días que quedan) lo hace lib/planChange en el paso 6.
    const chosenPlan = isPlanId(planId) ? planId : restaurant.subscription_plan;
    const effectivePlan = resubscribe ? restaurant.subscription_plan : chosenPlan;
    const sub = await createSubscription({
      cardTokenId: token,
      plan:        effectivePlan,
      payerEmail:  email,
      userId,
      startDate:   startsLater ? startDate : null,
    });

    if (sub.outcome !== 'approved') {
      console.error(`save-card — suscripción ${sub.outcome}:`, sub.detail);
      return NextResponse.json(
        { error: sub.outcome === 'rejected' ? friendlyChargeError(sub.detail) : 'Hubo un problema al procesar la tarjeta. Volvé a intentar en unos minutos.' },
        { status: sub.outcome === 'rejected' ? 402 : 502 },
      );
    }

    // La suscripción vieja (si cambió la tarjeta durante la prueba) se cancela en MP; si MP no confirma, solo se loguea.
    await keepCardForOneOffs(customerId, saveCardToken);
    const release = await releasePreapproval(restaurant.mp_preapproval_id, cancelPreapproval);
    if (release.code === 'CANCEL_FAILED') console.error(releaseLogLine('save-card', release, restaurant.id));

    const cardLastFour = typedLast4;
    const cardBrand = paymentMethodId ?? '';
    const updatePayload: Record<string, any> = {
      mp_preapproval_id: sub.preapprovalId,
      mp_customer_id:    customerId,
      // Ya no se cobra con la tarjeta guardada: la cobra la suscripción de MP
      mp_card_id:        null,
      card_last_four:    cardLastFour,
      card_brand:        cardBrand,
      subscription_plan: effectivePlan,
      last_charge_error:    null,
      last_charge_error_at: null,
    };
    if (updatingCard) {
      // Sigue activa; solo cambia la tarjeta (y la suscripción que la cobra)
      updatePayload.next_payment_date = startDate;
    } else if (resubscribe || !startsLater) {
      // Vuelve a estar activa: el próximo cobro es el de la suscripción
      updatePayload.subscription_status = 'active';
      updatePayload.next_payment_date = startsLater ? startDate : null;
      updatePayload.payment_grace_until = null;
      // Ya no es una cuenta cancelada con días pagos: la fecha pasa a ser el próximo cobro (next_payment_date)
      if (resubscribe) updatePayload.grace_period_until = null;
    } else {
      updatePayload.trial_ends_at = startDate;
    }

    const { error: updateError } = await supabase.from('restaurants').update(updatePayload).eq('user_id', userId);
    if (updateError) {
      console.error('Supabase UPDATE error (save-card):', updateError);
      return NextResponse.json({ error: 'Error al guardar datos en la base de datos' }, { status: 500 });
    }

    // 6. Volver a suscribirse a un plan más caro: diferencia por los días que quedan del período ya pagado.
    if (resubscribe && chosenPlan !== restaurant.subscription_plan) {
      const { data: fresh } = await supabase.from('restaurants').select(PLAN_CHANGE_SELECT).eq('user_id', userId).maybeSingle();
      const base = { ...(fresh as any), owner_email: (fresh as any)?.owner_email || email };
      const planResult = await applyPlanChange(supabase, base, chosenPlan, { cardToken: typeof prorateToken === 'string' ? prorateToken : null });
      if (!planResult.ok) {
        // Rechazo de la tarjeta (o falta el código): se deshace todo y no queda re-suscripto.
        await cancelPreapproval(sub.preapprovalId).catch(() => null);
        await supabase.from('restaurants').update({
          subscription_status: restaurant.subscription_status, subscription_plan: restaurant.subscription_plan,
          mp_preapproval_id: null, card_last_four: null, card_brand: null, next_payment_date: null,
          grace_period_until: restaurant.grace_period_until,
        }).eq('user_id', userId);
        return NextResponse.json({ error: planResult.message, code: planResult.code }, { status: planResult.status });
      }
      return NextResponse.json({
        success: true, resubscribed: true, card_last_four: cardLastFour, card_brand: cardBrand,
        plan: chosenPlan, firstChargeDate: startDate,
        amountToday: planResult.amountToday,
        // ojo: no usar 'charged' (el formulario lo lee como cobro de reactivación fallido)
        prorateCharged: planResult.charged, pending: planResult.pending,
      });
    }

    if (resubscribe) {
      return NextResponse.json({
        success: true, resubscribed: true, card_last_four: cardLastFour, card_brand: cardBrand,
        plan: effectivePlan, firstChargeDate: startDate, amountToday: 0, prorateCharged: false, pending: false,
      });
    }

    // 7. Gracias: tarjeta cargada en la prueba. No cambia la respuesta ni lo guardado.
    await thanksAfterSave({
      restaurantId: restaurant.id, ownerEmail: restaurant.owner_email, name: restaurant.name,
      reactivated: false, statusBefore: restaurant.subscription_status,
      createdAt: trialBase, trialEndsAt: startDate,
      plan: effectivePlan, cardBrand, cardLast4: cardLastFour,
    });

    return NextResponse.json({ success: true, card_last_four: cardLastFour, card_brand: cardBrand });
  } catch (err: any) {
    console.error('SERVER ERROR (save-card):', err);
    return NextResponse.json({ error: err.message || 'Error interno' }, { status: 500 });
  }
}
