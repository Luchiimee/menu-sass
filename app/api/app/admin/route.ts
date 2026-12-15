// GET /api/app/admin — SuperAdmin en la app Android: métricas y usuarios (los nuevos primero).
// Mismos datos que /admin/snappy (lib/adminOverview + lib/adminMetrics). Solo hasAdminSnappyAccess
// (401 sin sesión, 403 sin acceso). Sesión por cookie o "Authorization: Bearer". Sin promo remeras.
// Los logs llevan solo un código corto: nunca correos ni datos de locales.
import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-server';
import { hasAdminSnappyAccess } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { ADMIN_FIRST_PAID_SELECT, ADMIN_PROFILE_SELECT, ADMIN_RESTAURANT_SELECT, buildAdminOverview } from '@/lib/adminOverview';
import { classifyUser, adminMetrics, isExcludedEmail } from '@/lib/adminMetrics';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401, headers: NO_STORE });
  if (!hasAdminSnappyAccess(user.email)) return NextResponse.json({ error: 'No autorizado' }, { status: 403, headers: NO_STORE });

  const db = getSupabaseAdmin();
  const [profiles, restaurants, firstPaid] = await Promise.all([
    fetchAllPages<Record<string, unknown>>((from, to) =>
      db.from('profiles').select(ADMIN_PROFILE_SELECT).order('id', { ascending: true }).range(from, to) as never),
    fetchAllPages<Record<string, unknown>>((from, to) =>
      db.from('restaurants').select(ADMIN_RESTAURANT_SELECT).order('id', { ascending: true }).range(from, to) as never),
    fetchAllPages<Record<string, unknown>>((from, to) =>
      db.from('restaurants').select(ADMIN_FIRST_PAID_SELECT).order('id', { ascending: true }).range(from, to) as never),
  ]);
  const error = profiles.error ?? restaurants.error;
  if (error) {
    console.error(`[app/admin] error_datos ${error.code ?? 'sin_codigo'}`);
    return NextResponse.json({ error: 'error_datos' }, { status: 500, headers: NO_STORE });
  }

  const now = new Date();
  const rows = buildAdminOverview(profiles.data, restaurants.data, firstPaid.error ? [] : firstPaid.data).map((row) => {
    const c = classifyUser(row.profile, row.restaurant, now);
    return { ...row, status: c.status, label: c.label, reason: c.reason, diffDays: c.diffDays };
  });
  const users = rows.map((r) => ({
    id: r.profile.id, name: r.profile.first_name ?? null, email: r.profile.email ?? null, phone: r.profile.phone ?? null,
    createdAt: r.profile.created_at ?? null, diffDays: r.diffDays,
    slug: r.restaurant?.slug ?? null, plan: r.restaurant?.subscription_plan ?? null,
    subscriptionStatus: r.restaurant?.subscription_status ?? null, firstPaidAt: r.restaurant?.first_paid_at ?? null,
    status: r.status, label: r.label, reason: r.reason || null, admin: isExcludedEmail(r.profile.email),
  }));
  return NextResponse.json(
    { metrics: adminMetrics(rows), users, truncated: profiles.truncated || restaurants.truncated },
    { headers: NO_STORE },
  );
}
