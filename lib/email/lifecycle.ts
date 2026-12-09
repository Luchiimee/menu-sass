// Mails de ciclo de vida de Snappy: a quién le toca cada uno (funciones puras) y las plantillas.
//
//   trial_ending   días 10 a 13 desde el alta, local en prueba sin tarjeta ni preapproval.
//   trial_followup días 20 a 30 desde el alta, local que NUNCA se suscribió.
//   card_check     1 a 2 días antes del primer cobro, local en prueba CON tarjeta guardada: pide revisar que los datos
//                  de la tarjeta (sobre todo el DNI del titular) estén bien, porque un dato mal cargado no se detecta
//                  al guardar durante la prueba y recién falla el día del cobro.
//
//   payment_failed cobro rechazado: el local quedó 'paused' con los días de gracia corriendo. Explica el motivo probable y
//                  hasta cuándo tiene para arreglar la tarjeta. Se manda una vez por rechazo (la clave lleva el día en que
//                  vence la gracia: un rechazo de otro mes, con otra gracia, manda el suyo).
//
// Estos mails siguen contando desde restaurants.created_at A PROPÓSITO: la prueba ahora cuenta desde el registro
// (lib/trialBase.ts), pero cambiar la base acá mandaría mails retroactivos a cuentas existentes.
//
// Los días se cuentan por día de calendario argentino (lib/email/dates.ts) y los dos extremos
// entran. Cada mail se manda una sola vez por local: eso lo garantiza email_log
// (docs/sql/16_email_log.sql, dedupe_key = '<kind>:<restaurant_id>'), no estas funciones.
// SOLO selección y texto: no envía nada ni toca la base.
//
// Importa solo con rutas relativas (sin alias) para probarla sin red: scripts/check-lifecycle-emails.mjs.

import { diasDesde, diaArg, fechaLargaArg } from './dates.ts';
import { inPaymentGrace, PAYMENT_GRACE_DAYS } from '../paymentGrace.ts';
import { friendlyChargeError } from '../chargeErrors.ts';
import { TRIAL_DAYS, trialExpiresAt, trialLastDay as trialLastDayOf, firstChargeDate } from '../trial.ts';
import { PLAN_PRICES, isPlanId } from '../plans.ts';
import { cardLabel } from './thanks.ts';
import { whatsappLink } from './contact.ts';
import { emailButton, emailLayout, escapeHtml } from './layout.ts';
import { unsubscribeHeaders } from './unsubscribe.ts';

export { TRIAL_DAYS };
export const TRIAL_ENDING_FROM_DAY = 10;
export const TRIAL_ENDING_TO_DAY = 13;
export const TRIAL_FOLLOWUP_FROM_DAY = 20;
export const TRIAL_FOLLOWUP_TO_DAY = 30;
// card_check: se manda cuando faltan entre 1 y 2 días de calendario argentino para el primer cobro.
export const CARD_CHECK_MIN_DAYS_BEFORE = 1;
export const CARD_CHECK_MAX_DAYS_BEFORE = 2;

export const PLAN_URL = 'https://snappy.uno/dashboard/plan';
export const WA_TEXT_ENDING = 'Hola, tengo una duda sobre mi prueba de Snappy';
export const WA_TEXT_PAYMENT = 'Hola, no pudieron cobrarme la suscripción de Snappy y necesito ayuda';
export const WA_TEXT_FOLLOWUP = 'Hola, probé Snappy y quiero ayuda para empezar';

export type EmailKind = 'trial_ending' | 'trial_followup' | 'card_check' | 'payment_failed';

// Campos de restaurants que usan los mails (nombres reales de la tabla).
export type LifecycleRestaurant = {
  id: string;
  name: string | null;
  owner_email: string | null;
  created_at: string | null;
  subscription_status: string | null;
  mp_card_id: string | null;
  mp_preapproval_id: string | null;
  trial_ends_at: string | null;
  grace_period_until: string | null;
  // Solo los usa card_check; opcionales para no romper a quien arma filas sin estos campos.
  subscription_plan?: string | null;
  card_last_four?: string | null;
  card_brand?: string | null;
  first_paid_at?: string | null;
  // Solo los usa payment_failed
  payment_grace_until?: string | null;
  last_charge_error?: string | null;
  last_charge_error_at?: string | null;
};

export const dedupeKey = (kind: EmailKind, restaurantId: string) => `${kind}:${restaurantId}`;

// Clave de email_log de un mail para este local. payment_failed lleva además el día (argentino) en que vence la gracia:
// cada rechazo tiene su propia gracia, así un rechazo de otro mes manda su mail y uno ya avisado no se repite.
export function dedupeKeyFor(kind: EmailKind, r: Pick<LifecycleRestaurant, 'id' | 'payment_grace_until'>): string {
  if (kind === 'payment_failed' && r.payment_grace_until) {
    const t = new Date(r.payment_grace_until);
    if (!Number.isNaN(t.getTime())) return `${dedupeKey(kind, r.id)}:${diaArg(t)}`;
  }
  return dedupeKey(kind, r.id);
}

const norm = (e?: string | null) => (e ?? '').toLowerCase().trim();

// Filtros comunes: sin email, admin (ADMIN_EMAILS) o en ventana de gracia futura.
function passesCommon(r: LifecycleRestaurant, now: Date, adminEmails: string[]): boolean {
  const email = norm(r.owner_email);
  if (!email) return false;
  if (adminEmails.map(norm).includes(email)) return false;
  if (r.grace_period_until && new Date(r.grace_period_until) > now) return false;
  return true;
}

const PAID_OR_BLOCKED = ['active', 'authorized', 'paused', 'cancelled'];
const hasValue = (v?: string | null) => !!v && v.trim() !== '';

function inWindow(r: LifecycleRestaurant, now: Date, from: number, to: number): boolean {
  const d = diasDesde(r.created_at, now);
  return d !== null && d >= from && d <= to;
}

export function selectTrialEnding(rows: LifecycleRestaurant[], now: Date, adminEmails: string[]): LifecycleRestaurant[] {
  return rows.filter((r) =>
    passesCommon(r, now, adminEmails) &&
    !PAID_OR_BLOCKED.includes(r.subscription_status ?? '') &&
    !hasValue(r.mp_card_id) &&
    !hasValue(r.mp_preapproval_id) &&
    inWindow(r, now, TRIAL_ENDING_FROM_DAY, TRIAL_ENDING_TO_DAY)
  );
}

// Días de calendario argentino que faltan para el primer cobro (la fecha que cobra cron/charge). null si no hay fecha.
function daysUntilFirstCharge(r: LifecycleRestaurant, now: Date): number | null {
  const charge = firstChargeDate(r.created_at, r.trial_ends_at);
  if (!charge) return null;
  const d = diasDesde(charge, now); // días desde el cobro hasta hoy: negativo si el cobro es futuro
  return d === null ? null : -d;
}

export function selectCardCheck(rows: LifecycleRestaurant[], now: Date, adminEmails: string[]): LifecycleRestaurant[] {
  return rows.filter((r) => {
    if (!passesCommon(r, now, adminEmails)) return false;
    if (r.subscription_status !== 'trialing') return false;
    if (!hasValue(r.mp_card_id) && !hasValue(r.mp_preapproval_id)) return false;
    if (hasValue(r.first_paid_at)) return false; // ya cobró alguna vez: no es un primer cobro
    const d = daysUntilFirstCharge(r, now);
    return d !== null && d >= CARD_CHECK_MIN_DAYS_BEFORE && d <= CARD_CHECK_MAX_DAYS_BEFORE;
  });
}

// Local pausado por un cobro rechazado, con la gracia todavía corriendo.
export function selectPaymentFailed(rows: LifecycleRestaurant[], now: Date, adminEmails: string[]): LifecycleRestaurant[] {
  return rows.filter((r) => passesCommon(r, now, adminEmails) && inPaymentGrace(r, now));
}

export function selectTrialFollowup(rows: LifecycleRestaurant[], now: Date, adminEmails: string[]): LifecycleRestaurant[] {
  return rows.filter((r) =>
    passesCommon(r, now, adminEmails) &&
    !PAID_OR_BLOCKED.includes(r.subscription_status ?? '') &&
    !hasValue(r.mp_card_id) &&
    !hasValue(r.mp_preapproval_id) &&
    !hasValue(r.trial_ends_at) &&
    inWindow(r, now, TRIAL_FOLLOWUP_FROM_DAY, TRIAL_FOLLOWUP_TO_DAY)
  );
}

// Fin y último día de la prueba: la regla vive en lib/trial.ts (00:00 AR del día 15 desde el alta).
// Estas dos funciones solo se quedan con la firma de los mails (created_at siempre presente).
export function trialEndDate(createdAt: string): Date {
  return trialExpiresAt(createdAt) as Date;
}

export function trialLastDay(createdAt: string): Date {
  return trialLastDayOf(createdAt) as Date;
}

export type LifecycleEmail = { subject: string; html: string; text: string; headers?: Record<string, string> };

const display = (name?: string | null) => (name && name.trim() ? name.trim() : 'tu local');

export function trialEndingEmail(data: { name: string | null; lastDay: Date }): LifecycleEmail {
  const name = display(data.name);
  const fecha = fechaLargaArg(data.lastDay);
  const html = emailLayout('Tu prueba de Snappy está por vencer', `
              <h1 style="margin:0 0 8px;font-size:26px;font-weight:900;color:#15160E;letter-spacing:-0.5px;line-height:1.2;">
                Tu prueba está por terminar
              </h1>
              <p style="margin:0 0 24px;font-size:14px;color:#86877B;line-height:1.6;">
                Te quedan unos días para cargar una tarjeta y seguir usando Snappy en <strong>${escapeHtml(name)}</strong>.
              </p>
              <p style="margin:0 0 32px;font-size:15px;color:#15160E;line-height:1.6;">
                Tu prueba de 14 días termina el <strong>${fecha}</strong> inclusive. Si cargás una tarjeta antes,
                tu menú y tus pedidos siguen funcionando sin cortes.
              </p>

              ${emailButton(PLAN_URL, 'Cargar mi tarjeta')}

              <p style="margin:24px 0 0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                ¿Dudas? <a href="${whatsappLink(WA_TEXT_ENDING)}" style="color:#1BB179;text-decoration:none;">Escribinos por WhatsApp</a>
              </p>

              <hr style="border:none;border-top:1px solid #ECEBE3;margin:40px 0;" />

              <p style="margin:0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                Recibiste este email porque tenés una cuenta en
                <a href="https://snappy.uno" style="color:#1BB179;text-decoration:none;">snappy.uno</a>.
              </p>
`);
  const text = `Tu prueba está por terminar

Te quedan unos días para cargar una tarjeta y seguir usando Snappy en ${name}.

Tu prueba de 14 días termina el ${fecha} inclusive. Si cargás una tarjeta antes, tu menú y tus pedidos siguen funcionando sin cortes.

Cargar mi tarjeta: ${PLAN_URL}

¿Dudas? Escribinos por WhatsApp: ${whatsappLink(WA_TEXT_ENDING)}

Recibiste este email porque tenés una cuenta en snappy.uno.

© ${new Date().getFullYear()} Snappy · hola@snappy.uno
`;
  return { subject: `Tu prueba de Snappy termina el ${fecha}`, html, text };
}

export function cardCheckEmail(data: {
  name: string | null;
  chargeDate: Date;
  plan?: string | null;
  cardBrand?: string | null;
  cardLast4?: string | null;
}): LifecycleEmail {
  const name = display(data.name);
  const fecha = fechaLargaArg(data.chargeDate);
  const price = isPlanId(data.plan) ? `$${new Intl.NumberFormat('es-AR').format(PLAN_PRICES[data.plan])}` : null;
  const card = cardLabel(data.cardBrand, data.cardLast4);
  const cobro = `${price ? `${price} ` : ''}${card ? `a tu ${card}` : 'a la tarjeta que cargaste'}`.trim();
  const html = emailLayout('Revisá tu tarjeta antes del primer cobro', `
              <h1 style="margin:0 0 8px;font-size:26px;font-weight:900;color:#15160E;letter-spacing:-0.5px;line-height:1.2;">
                Tu primer cobro es el ${fecha}
              </h1>
              <p style="margin:0 0 24px;font-size:14px;color:#86877B;line-height:1.6;">
                Un aviso tranquilo para que todo salga bien en <strong>${escapeHtml(name)}</strong>.
              </p>
              <p style="margin:0 0 16px;font-size:15px;color:#15160E;line-height:1.6;">
                Ese día, cuando termina tu prueba gratis, vamos a cobrar ${escapeHtml(cobro)}.
              </p>
              <p style="margin:0 0 32px;font-size:15px;color:#15160E;line-height:1.6;">
                Revisá que los datos de la tarjeta estén bien, sobre todo el <strong>DNI del titular</strong>:
                tiene que ser el de la persona a cuyo nombre está la tarjeta. Si algo no coincide, podés cambiarla
                en un minuto desde Mi plan. Si el cobro no se pudo hacer, no se corta nada de golpe: tenés unos días
                para corregirla con tu menú funcionando.
              </p>

              ${emailButton(PLAN_URL, 'Revisar mi tarjeta')}

              <p style="margin:24px 0 0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                ¿Dudas? <a href="${whatsappLink(WA_TEXT_ENDING)}" style="color:#1BB179;text-decoration:none;">Escribinos por WhatsApp</a>
              </p>

              <hr style="border:none;border-top:1px solid #ECEBE3;margin:40px 0;" />

              <p style="margin:0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                Recibiste este email porque tenés una cuenta en
                <a href="https://snappy.uno" style="color:#1BB179;text-decoration:none;">snappy.uno</a>.
              </p>
`);
  const text = `Tu primer cobro es el ${fecha}

Un aviso tranquilo para que todo salga bien en ${name}.

Ese día, cuando termina tu prueba gratis, vamos a cobrar ${cobro}.

Revisá que los datos de la tarjeta estén bien, sobre todo el DNI del titular: tiene que ser el de la persona a cuyo nombre está la tarjeta. Si algo no coincide, podés cambiarla en un minuto desde Mi plan. Si el cobro no se pudo hacer, no se corta nada de golpe: tenés unos días para corregirla con tu menú funcionando.

Revisar mi tarjeta: ${PLAN_URL}

¿Dudas? Escribinos por WhatsApp: ${whatsappLink(WA_TEXT_ENDING)}

Recibiste este email porque tenés una cuenta en snappy.uno.

© ${new Date().getFullYear()} Snappy · hola@snappy.uno
`;
  return { subject: `Tu primer cobro de Snappy es el ${fecha}: revisá tu tarjeta`, html, text };
}

// El motivo del rechazo (last_charge_error) solo vale si es de ESTE rechazo: lo escribe el cron de cobros al rechazar, pero un
// rechazo que llegó por el webhook de Mercado Pago no lo escribe y podría quedar el de un mes anterior. Se acepta si se
// guardó dentro de los días de gracia + 1 antes de que venza esta gracia; si no, se explica en general.
const REASON_FRESH_MS = (PAYMENT_GRACE_DAYS + 1) * 86400000;

export function paymentFailedReason(r: Pick<LifecycleRestaurant, 'payment_grace_until' | 'last_charge_error' | 'last_charge_error_at'>): string | null {
  if (!hasValue(r.last_charge_error) || !r.last_charge_error_at || !r.payment_grace_until) return null;
  const at = new Date(r.last_charge_error_at).getTime();
  const until = new Date(r.payment_grace_until).getTime();
  if (!Number.isFinite(at) || !Number.isFinite(until)) return null;
  if (at > until || until - at > REASON_FRESH_MS) return null;
  return friendlyChargeError(r.last_charge_error);
}

export function paymentFailedEmail(data: {
  name: string | null;
  graceUntil: Date;
  reason?: string | null;
  plan?: string | null;
  cardBrand?: string | null;
  cardLast4?: string | null;
}): LifecycleEmail {
  const name = display(data.name);
  const hasta = fechaLargaArg(data.graceUntil);
  const price = isPlanId(data.plan) ? `$${new Intl.NumberFormat('es-AR').format(PLAN_PRICES[data.plan])}` : null;
  const card = cardLabel(data.cardBrand, data.cardLast4);
  const cobro = `${price ? `de ${price} ` : ''}${card ? `a tu ${card}` : 'a tu tarjeta'}`.trim();
  const motivo = data.reason && data.reason.trim()
    ? data.reason.trim()
    : 'Suele ser por falta de saldo o límite, una tarjeta vencida o dada de baja, un dato mal cargado (sobre todo el DNI del titular) o un bloqueo del banco para compras online.';
  const html = emailLayout('No pudimos cobrar tu suscripción de Snappy', `
              <h1 style="margin:0 0 8px;font-size:26px;font-weight:900;color:#15160E;letter-spacing:-0.5px;line-height:1.2;">
                No pudimos hacer el cobro
              </h1>
              <p style="margin:0 0 24px;font-size:14px;color:#86877B;line-height:1.6;">
                Un aviso para que <strong>${escapeHtml(name)}</strong> no tenga interrupciones.
              </p>
              <p style="margin:0 0 16px;font-size:15px;color:#15160E;line-height:1.6;">
                Intentamos cobrar tu suscripción ${escapeHtml(cobro)} y el pago no se pudo completar.
              </p>
              <p style="margin:0 0 16px;font-size:15px;color:#15160E;line-height:1.6;">
                <strong>Motivo probable:</strong> ${escapeHtml(motivo)}
              </p>
              <p style="margin:0 0 32px;font-size:15px;color:#15160E;line-height:1.6;">
                No se corta nada de golpe: tenés <strong>${PAYMENT_GRACE_DAYS} días, hasta el ${hasta}</strong>, con tu menú y tu panel
                funcionando. Si en ese plazo actualizás la tarjeta, seguís como siempre; si no, el servicio se limita.
              </p>

              ${emailButton(PLAN_URL, 'Actualizar mi tarjeta')}

              <p style="margin:24px 0 0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                ¿Dudas? <a href="${whatsappLink(WA_TEXT_PAYMENT)}" style="color:#1BB179;text-decoration:none;">Escribinos por WhatsApp</a>
              </p>

              <hr style="border:none;border-top:1px solid #ECEBE3;margin:40px 0;" />

              <p style="margin:0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                Recibiste este email porque tenés una cuenta en
                <a href="https://snappy.uno" style="color:#1BB179;text-decoration:none;">snappy.uno</a>.
              </p>
`);
  const text = `No pudimos hacer el cobro

Un aviso para que ${name} no tenga interrupciones.

Intentamos cobrar tu suscripción ${cobro} y el pago no se pudo completar.

Motivo probable: ${motivo}

No se corta nada de golpe: tenés ${PAYMENT_GRACE_DAYS} días, hasta el ${hasta}, con tu menú y tu panel funcionando. Si en ese plazo actualizás la tarjeta, seguís como siempre; si no, el servicio se limita.

Actualizar mi tarjeta: ${PLAN_URL}

¿Dudas? Escribinos por WhatsApp: ${whatsappLink(WA_TEXT_PAYMENT)}

Recibiste este email porque tenés una cuenta en snappy.uno.

© ${new Date().getFullYear()} Snappy · hola@snappy.uno
`;
  return { subject: `No pudimos cobrar tu suscripción de Snappy: actualizá tu tarjeta hasta el ${hasta}`, html, text };
}

// `unsubscribeUrl`: link de baja (página /baja) que va visible al pie, en HTML y en texto.
// `unsubscribeApiUrl`: endpoint de un clic para los headers List-Unsubscribe. Sin ellos el mail
// sale sin baja (solo para pruebas de plantilla: la corrida no manda el B sin link de baja).
export function trialFollowupEmail(data: {
  name: string | null;
  unsubscribeUrl?: string | null;
  unsubscribeApiUrl?: string | null;
}): LifecycleEmail {
  const name = display(data.name);
  const unsubHtml = data.unsubscribeUrl
    ? `
              <p style="margin:12px 0 0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                ¿No querés recibir más este tipo de mails?
                <a href="${escapeHtml(data.unsubscribeUrl)}" style="color:#86877B;text-decoration:underline;">Date de baja acá</a>.
              </p>`
    : '';
  const unsubText = data.unsubscribeUrl
    ? `\n¿No querés recibir más este tipo de mails? Date de baja acá: ${data.unsubscribeUrl}\n`
    : '';
  const html = emailLayout('Se venció tu prueba de Snappy', `
              <h1 style="margin:0 0 8px;font-size:26px;font-weight:900;color:#15160E;letter-spacing:-0.5px;line-height:1.2;">
                Se venció tu prueba
              </h1>
              <p style="margin:0 0 24px;font-size:14px;color:#86877B;line-height:1.6;">
                La prueba de <strong>${escapeHtml(name)}</strong> en Snappy terminó. ¿Necesitás ayuda?
              </p>
              <p style="margin:0 0 32px;font-size:15px;color:#15160E;line-height:1.6;">
                Si algo no te cerró o te quedó una duda, escribinos por WhatsApp y te damos una mano.
                Cuando quieras retomar, elegí un plan y tu menú vuelve a estar activo.
              </p>

              ${emailButton(whatsappLink(WA_TEXT_FOLLOWUP), 'Hablar por WhatsApp')}

              <p style="margin:24px 0 0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                O mirá los planes: <a href="${PLAN_URL}" style="color:#1BB179;text-decoration:none;">snappy.uno/dashboard/plan</a>
              </p>

              <hr style="border:none;border-top:1px solid #ECEBE3;margin:40px 0;" />

              <p style="margin:0;font-size:12px;color:#86877B;text-align:center;line-height:1.6;">
                Recibiste este email porque tenés una cuenta en
                <a href="https://snappy.uno" style="color:#1BB179;text-decoration:none;">snappy.uno</a>.
              </p>${unsubHtml}
`);
  const text = `Se venció tu prueba

La prueba de ${name} en Snappy terminó. ¿Necesitás ayuda?

Si algo no te cerró o te quedó una duda, escribinos por WhatsApp y te damos una mano. Cuando quieras retomar, elegí un plan y tu menú vuelve a estar activo.

Hablar por WhatsApp: ${whatsappLink(WA_TEXT_FOLLOWUP)}

O mirá los planes: ${PLAN_URL}

Recibiste este email porque tenés una cuenta en snappy.uno.
${unsubText}
© ${new Date().getFullYear()} Snappy · hola@snappy.uno
`;
  const headers = unsubscribeHeaders(data.unsubscribeApiUrl);
  return { subject: 'Se venció tu prueba de Snappy: ¿necesitás ayuda?', html, text, ...(headers ? { headers } : {}) };
}
