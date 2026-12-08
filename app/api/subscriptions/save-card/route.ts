import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSessionUser } from '@/lib/auth-server';
import { createSubscription, friendlyChargeError, cancelPreapproval } from '@/lib/mercadopagoBilling';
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

export async function POST(req: Request) {
  try {
    // 1. Autenticación
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    const userId = sessionUser.id;

    // 2. Body
    const { token, paymentMethodId, email, planId, cardLast4 } = await req.json();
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
        .select('id, created_at, mp_customer_id, mp_preapproval_id, subscription_status, subscription_plan, trial_ends_at, grace_period_until, owner_email, name')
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
    // ahora (ya pagó hasta esa fecha): se guarda la tarjeta y el cron cobra al vencer la gracia (cron/charge ya cobra
    // cancelled + gracia vencida + mp_card_id). Si elige un plan más caro, la diferencia va por lib/planChange.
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

    // 5. Borrar tarjetas anteriores del customer
    const existingCardsRes = await fetch(
      `${MP_BASE}/v1/customers/${customerId}/cards`,
      { headers: mpHeaders() }
    );
    const existingCards = await existingCardsRes.json();

    if (!existingCardsRes.ok) {
      console.error('save-card — error listando tarjetas existentes:', JSON.stringify(existingCards, null, 2));
    } else if (Array.isArray(existingCards) && existingCards.length > 0) {
      await Promise.all(
        existingCards.map(async (c: any) => {
          const delRes = await fetch(`${MP_BASE}/v1/customers/${customerId}/cards/${c.id}`, {
            method: 'DELETE',
            headers: mpHeaders(),
          });
          if (!delRes.ok) {
            const delBody = await delRes.json().catch(() => null);
            console.error(`save-card — error borrando tarjeta vieja ${c.id}:`, JSON.stringify(delBody, null, 2));
          }
        })
      );
    }

    // 6. Guardar nueva tarjeta
    const cardRes = await fetch(`${MP_BASE}/v1/customers/${customerId}/cards`, {
      method: 'POST',
      headers: mpHeaders(crypto.randomUUID()),
      body: JSON.stringify({ token }),
    });
    const card = await cardRes.json();

    if (!cardRes.ok) {
      console.error('MP saveCard ERROR:', JSON.stringify(card, null, 2));
      return NextResponse.json(
        { error: card.message || 'Error al guardar la tarjeta en Mercado Pago' },
        { status: 502 }
      );
    }

    const cardId: string = card.id;
    const cardLastFour: string = card.last_four_digits ?? '';
    // El brand real viene anidado en payment_method.id (ej: "visa", "master") — no en payment_method_id
    const cardBrand: string = card.payment_method?.id ?? paymentMethodId ?? '';

    // 7. Calcular trial_ends_at
    let trialEndsAt: string | null = null;

    if (inGrace) {
      // Usuarios migrados en gracia: el cron cobra en grace_period_until
      trialEndsAt = restaurant.grace_period_until;
    } else if (restaurant.trial_ends_at) {
      // Ya tiene trial_ends_at → mantenerla sin tocarla
      trialEndsAt = restaurant.trial_ends_at;
    } else {
      // Sin trial_ends_at → la fecha de fin de la prueba (lib/trial: 00:00 hora Argentina del día 15 desde la base)
      trialEndsAt = trialExpiresAt(trialBase)?.toISOString() ?? null;
    }

    // 7.b Preapproval viejo: se cancela en MP y recién ahí se borra el id. Si MP no
    // confirma, se conserva la referencia y el guardado de la tarjeta sigue igual.
    const release = await releasePreapproval(restaurant.mp_preapproval_id, cancelPreapproval);
    if (release.code === 'CANCEL_FAILED') {
      console.error(releaseLogLine('save-card', release, restaurant.id));
    }

    // 8. UPDATE restaurants
    const updatePayload: Record<string, any> = {
      mp_customer_id:  customerId,
      mp_card_id:      cardId,
      card_last_four:  cardLastFour,
      card_brand:      cardBrand,
    };
    if (release.clearId) updatePayload.mp_preapproval_id = null;

    // Re-suscripción: el plan nuevo (si cambia) lo aplica lib/planChange después de guardar la tarjeta, porque
    // puede llevar el cobro de la diferencia. Sin cambio de plan, nada más que la tarjeta.
    const resubNewPlan = resubscribe && isPlanId(planId) && planId !== restaurant.subscription_plan ? planId : null;
    if (planId && !resubscribe) updatePayload.subscription_plan = planId;
    if (trialEndsAt) updatePayload.trial_ends_at = trialEndsAt;
    if (resubscribe) {
      updatePayload.last_charge_error = null;
      updatePayload.last_charge_error_at = null;
    }

    const { error: updateError } = await supabase
      .from('restaurants')
      .update(updatePayload)
      .eq('user_id', userId);

    if (updateError) {
      console.error('Supabase UPDATE error (save-card):', updateError);
      return NextResponse.json(
        { error: 'Error al guardar datos en la base de datos' },
        { status: 500 }
      );
    }

    // 8.a Re-suscripción a otro plan: cobro de la diferencia si sube (reglas de lib/planProration). Si la tarjeta
    // rechaza ese cobro, se deshace todo: no queda re-suscripto y ve el motivo.
    if (resubscribe) {
      let planResult: any = null;
      if (resubNewPlan) {
        const { data: fresh } = await supabase.from('restaurants').select(PLAN_CHANGE_SELECT).eq('user_id', userId).maybeSingle();
        planResult = await applyPlanChange(supabase, { ...fresh, owner_email: (fresh as any)?.owner_email || email }, resubNewPlan);
        if (!planResult.ok) {
          await supabase.from('restaurants').update({ mp_card_id: null, card_last_four: null, card_brand: null }).eq('user_id', userId);
          await fetch(`${MP_BASE}/v1/customers/${customerId}/cards/${cardId}`, { method: 'DELETE', headers: mpHeaders() }).catch(() => null);
          return NextResponse.json({ error: planResult.message, code: planResult.code }, { status: planResult.status });
        }
      }
      return NextResponse.json({
        success: true,
        resubscribed: true,
        card_last_four: cardLastFour,
        card_brand: cardBrand,
        plan: resubNewPlan ?? restaurant.subscription_plan,
        firstChargeDate: restaurant.grace_period_until,
        amountToday: planResult?.amountToday ?? 0,
        // ojo: no usar 'charged' (el formulario lo lee como cobro de reactivación fallido)
        prorateCharged: planResult?.charged ?? false,
        pending: planResult?.pending ?? false,
      });
    }

    // 8.b Gracias: tarjeta guardada sin cobro. No cambia la respuesta ni lo guardado.
    await thanksAfterSave({
      restaurantId: restaurant.id, ownerEmail: restaurant.owner_email, name: restaurant.name,
      reactivated: false, statusBefore: restaurant.subscription_status,
      createdAt: trialBase, trialEndsAt,
      plan: planId || restaurant.subscription_plan, cardBrand, cardLast4: cardLastFour,
    });

    // 9. Éxito guardando la tarjeta (usuario que NO estaba pausado/cancelado:
    // la reactivación con cobro ya se resolvió arriba en el paso 4.b).
    return NextResponse.json({ success: true, card_last_four: cardLastFour, card_brand: cardBrand });
  } catch (err: any) {
    console.error('SERVER ERROR (save-card):', err);
    return NextResponse.json({ error: err.message || 'Error interno' }, { status: 500 });
  }
}
