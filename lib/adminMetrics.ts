// SuperAdmin: situación de cada usuario y métricas (MRR, pagando, conversión, inactivos).
// Lo usan /admin/snappy (web) y /api/app/admin (app Android), así las dos muestran lo mismo.
import { ADMIN_EMAILS } from '@/lib/access';
import { isTrialBlockingHasCard } from '@/lib/trial';
import { trialBaseDate } from '@/lib/trialBase';

// Precios actualizados (Mayo 2026)
export const PRECIO_PLUS = 27000;
export const PRECIO_GO = 16900;
export const PRECIO_LIGHT = 10000;

export type UserStatus = 'pagando' | 'pago_cortado' | 'trial_vencido' | 'abandono' | 'activo';
export const STATUS_LABEL: Record<UserStatus, string> = {
  pagando: 'Pagando', pago_cortado: 'Pago Cortado', trial_vencido: 'Trial Vencido', abandono: 'Abandono Inicial', activo: 'Activo',
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type P = { email?: any; created_at?: any; [k: string]: any };
type R = { subscription_status?: any; subscription_plan?: any; slug?: any; created_at?: any; has_card?: any; trial_ends_at?: any; [k: string]: any } | null | undefined;
/* eslint-enable @typescript-eslint/no-explicit-any */

export function classifyUser(p: P, r: R, now = new Date()) {
  const diffDays = Math.floor((now.getTime() - new Date(p.created_at).getTime()) / (1000 * 3600 * 24));
  let status: UserStatus = 'activo';
  let reason = '';
  if (r?.subscription_status === 'authorized') {
    status = 'pagando';
  } else if (r?.subscription_status === 'cancelled' || r?.subscription_status === 'paused') {
    status = 'pago_cortado'; reason = 'Dejó de pagar';
  } else if (isTrialBlockingHasCard({ status: r?.subscription_status, createdAt: trialBaseDate(p.created_at, r?.created_at), hasCard: !!r?.has_card, trialEndsAt: r?.trial_ends_at, now })) {
    status = 'trial_vencido'; reason = 'No configuró pago';
  } else if ((!r?.slug || String(r.slug).includes('mi-local')) && diffDays >= 2) {
    status = 'abandono'; reason = 'Link por defecto';
  }
  return { status, label: STATUS_LABEL[status], reason, diffDays };
}

export const isExcludedEmail = (email: unknown) => ADMIN_EMAILS.includes(String(email ?? '').toLowerCase().trim());

// Métricas sin las cuentas admin (no son clientes reales)
export function adminMetrics(rows: { profile: P; restaurant: R; status: UserStatus }[]) {
  const real = rows.filter((d) => !isExcludedEmail(d.profile.email));
  const paying = real.filter((d) => d.restaurant?.subscription_status === 'authorized');
  const mrr = paying.reduce((acc, d) => {
    const plan = d.restaurant?.subscription_plan;
    return acc + (plan === 'plus' ? PRECIO_PLUS : plan === 'go' ? PRECIO_GO : plan === 'light' ? PRECIO_LIGHT : 0);
  }, 0);
  const conversion = real.length > 0 ? Number(((paying.length / real.length) * 100).toFixed(1)) : 0;
  const ghosts = real.filter((d) => d.status === 'abandono' || d.status === 'trial_vencido').length;
  return { mrr, paying: paying.length, conversion, ghosts, real: real.length };
}
