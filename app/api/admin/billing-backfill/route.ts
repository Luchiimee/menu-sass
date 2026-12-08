// GET /api/admin/billing-backfill — recupera para el Historial de facturación los cobros de suscripción hechos ANTES
// de que existiera billing_payments (19/11/2026). Solo admins de /admin/snappy.
//
//   ?days=120   cuántos días hacia atrás buscar en Mercado Pago (por defecto 120, máximo 365)
//   ?apply=1    guarda lo encontrado. Sin apply es una prueba: solo muestra qué guardaría.
//
// Busca los pagos de la cuenta de Snappy en Mercado Pago y los asocia a un local por: cliente de MP (payer.id =
// mp_customer_id), suscripción (preapproval) o descripción "Snappy - Plan X - <nombre del local>". Solo anota en el
// historial (upsert por mp_payment_id, sin duplicar): no cobra ni cambia nada de la cuenta.

import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-server';
import { hasAdminSnappyAccess } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { rowFromMpPayment, saveBillingPayment } from '@/lib/billingPayments';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE = { 'Cache-Control': 'no-store' };
const MP_BASE = 'https://api.mercadopago.com';

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401, headers: NO_STORE });
  if (!hasAdminSnappyAccess(user.email)) return NextResponse.json({ error: 'No autorizado' }, { status: 403, headers: NO_STORE });

  const url = new URL(req.url);
  const apply = url.searchParams.get('apply') === '1';
  const days = Math.min(365, Math.max(1, Number(url.searchParams.get('days')) || 120));

  const db = getSupabaseAdmin();
  const { data: restaurants, error } = await db
    .from('restaurants')
    .select('id, name, subscription_plan, mp_customer_id, mp_preapproval_id, owner_email');
  if (error) return NextResponse.json({ error: 'No se pudieron leer los locales' }, { status: 500, headers: NO_STORE });

  const byCustomer = new Map<string, any>();
  const byPreapproval = new Map<string, any>();
  const byName = new Map<string, any>();
  const byEmail = new Map<string, any>();
  for (const r of restaurants ?? []) {
    if (r.mp_customer_id) byCustomer.set(String(r.mp_customer_id), r);
    if (r.mp_preapproval_id) byPreapproval.set(String(r.mp_preapproval_id), r);
    if (r.name) byName.set(String(r.name).trim().toLowerCase(), r);
    if (r.owner_email) byEmail.set(String(r.owner_email).trim().toLowerCase(), r);
  }

  const headers = { Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}` };
  const begin = new Date(Date.now() - days * 86400000).toISOString();
  const end = new Date().toISOString();
  const found: { restaurant: string; payment: string; amount: number | null; status: string; date: string; matchedBy: string }[] = [];
  const unmatched: { payment: string; description: string; amount: number | null; status: string; date: string; payerEmail: string | null; subscription: string | null }[] = [];
  let saved = 0;

  for (let offset = 0; offset < 2000; offset += 100) {
    const q = `${MP_BASE}/v1/payments/search?range=date_created&begin_date=${encodeURIComponent(begin)}&end_date=${encodeURIComponent(end)}&sort=date_created&criteria=asc&limit=100&offset=${offset}`;
    const res = await fetch(q, { headers });
    if (!res.ok) return NextResponse.json({ error: `Mercado Pago http=${res.status}`, found, saved }, { status: 502, headers: NO_STORE });
    const data = await res.json();
    const results: any[] = Array.isArray(data?.results) ? data.results : [];

    for (const p of results) {
      const desc = String(p?.description ?? '');
      // Solo cobros de suscripción de Snappy (no los de los menús de los locales, que van a sus propias cuentas)
      // (las suscripciones personales de la cuenta, p. ej. "Suscripción a Meli+", no son de Snappy)
      const looksSnappy = /snappy/i.test(desc);
      if (!looksSnappy) continue;

      const subId = String(p?.metadata?.preapproval_id ?? p?.point_of_interaction?.transaction_data?.subscription_id ?? '');
      const nameMatch = desc.match(/Plan\s+\w+\s+-\s+(.+)$/i)?.[1]?.trim().toLowerCase();
      let r: any = null; let matchedBy = '';
      if (p?.payer?.id && byCustomer.has(String(p.payer.id))) { r = byCustomer.get(String(p.payer.id)); matchedBy = 'cliente'; }
      else if (subId && byPreapproval.has(subId)) { r = byPreapproval.get(subId); matchedBy = 'suscripción'; }
      else if (nameMatch && byName.has(nameMatch)) { r = byName.get(nameMatch); matchedBy = 'nombre'; }
      else if (p?.payer?.email && byEmail.has(String(p.payer.email).toLowerCase())) { r = byEmail.get(String(p.payer.email).toLowerCase()); matchedBy = 'email'; }

      const amount = Number.isFinite(Number(p?.transaction_amount)) ? Number(p.transaction_amount) : null;
      if (!r) {
        unmatched.push({
          payment: String(p?.id), description: desc.slice(0, 80), amount, status: String(p?.status ?? ''),
          date: String(p?.date_created ?? ''), payerEmail: p?.payer?.email ?? null, subscription: subId || null,
        });
        continue;
      }

      const row = rowFromMpPayment(p, r, new Date());
      if (!row) continue;
      found.push({ restaurant: r.name ?? r.id, payment: row.mp_payment_id, amount: row.amount, status: row.status, date: row.paid_at, matchedBy });
      if (apply && await saveBillingPayment(db, row)) saved++;
    }
    if (results.length < 100) break;
  }

  return NextResponse.json({ apply, days, found: found.length, saved, payments: found, unmatched }, { headers: NO_STORE });
}
