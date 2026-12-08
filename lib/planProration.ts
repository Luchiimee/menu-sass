// Cambio de plan a mitad de ciclo: cuánto se cobra HOY y cómo se clasifica un cobro fallido.
// Lógica pura, sin red ni imports con alias (se prueba con scripts/check-plan-proration.mjs).
//
// Reglas (acordadas con Luciano, 2026-12):
//   - Sube de plan y faltan MÁS de 5 días para el próximo cobro → se cobra hoy la diferencia proporcional
//     (días que faltan / 30 × diferencia de precio). El próximo cobro ya es el precio nuevo completo.
//   - Sube de plan y faltan 5 días o menos → hoy no se cobra nada; el próximo cobro es el precio nuevo.
//   - Baja de plan → hoy no se cobra ni se devuelve nada; el próximo cobro es el precio nuevo.
//   En todos los casos el plan nuevo se activa en el momento.

export const PRORATE_FREE_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PlanChangeReason = 'same_plan' | 'downgrade' | 'near_renewal' | 'no_renewal' | 'upgrade_charge';

export type PlanChangeQuote = {
  isUpgrade: boolean;
  daysRemaining: number;   // días enteros hasta el próximo cobro (0 si no se conoce)
  amountToday: number;     // lo que se cobra hoy (0 si no corresponde)
  reason: PlanChangeReason;
};

function toTime(v: unknown): number | null {
  if (typeof v !== 'string' && !(v instanceof Date)) return null;
  const t = v instanceof Date ? v.getTime() : Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

export function quotePlanChange(input: {
  currentPrice: number;
  newPrice: number;
  renewal: unknown;        // fecha del próximo cobro (ISO o Date)
  now: Date;
}): PlanChangeQuote {
  const { currentPrice, newPrice, now } = input;
  const isUpgrade = newPrice > currentPrice;
  const r = toTime(input.renewal);
  const daysRemaining = r === null ? 0 : Math.max(0, Math.ceil((r - now.getTime()) / DAY_MS));

  if (newPrice === currentPrice) return { isUpgrade: false, daysRemaining, amountToday: 0, reason: 'same_plan' };
  if (!isUpgrade) return { isUpgrade, daysRemaining, amountToday: 0, reason: 'downgrade' };
  if (r === null) return { isUpgrade, daysRemaining, amountToday: 0, reason: 'no_renewal' };
  if (daysRemaining <= PRORATE_FREE_DAYS) return { isUpgrade, daysRemaining, amountToday: 0, reason: 'near_renewal' };

  const diff = newPrice - currentPrice;
  const amount = Math.min(diff, Math.round((Math.min(daysRemaining, 30) / 30) * diff));
  if (amount <= 0) return { isUpgrade, daysRemaining, amountToday: 0, reason: 'near_renewal' };
  return { isUpgrade, daysRemaining, amountToday: amount, reason: 'upgrade_charge' };
}

// Un cobro que no salió: ¿lo rechazó el banco/la tarjeta (problema del cliente) o falló algo nuestro / de la red?
//   'card'   → no se cambia el plan, el cliente ve el motivo y prueba con otra tarjeta.
//   'ours'   → el plan cambia igual, la diferencia queda pendiente y el cron la reintenta.
export function classifyChargeFailure(outcome: 'rejected' | 'error', detail: unknown): 'card' | 'ours' {
  if (outcome !== 'rejected') return 'ours';
  const d = typeof detail === 'string' ? detail.trim() : '';
  if (/^cc_rejected/i.test(d) || /^CC_VAL_\d+/i.test(d)) return 'card';
  return 'ours';
}

// Referencia única de un prorrateo: la misma para todos los reintentos de ESE cambio (se guarda en
// external_reference del pago, así antes de reintentar se puede buscar si ya se cobró).
export function prorateReference(restaurantId: string, plan: string, renewal: unknown): string {
  const r = toTime(renewal);
  const day = r === null ? 'sin-fecha' : new Date(r).toISOString().slice(0, 10);
  return `prorate-${restaurantId}-${plan}-${day}`;
}

// Cuántas veces se reintenta un prorrateo pendiente (una por día, en el cron) antes de dejarlo para revisar a mano.
export const PRORATE_MAX_ATTEMPTS = 5;
