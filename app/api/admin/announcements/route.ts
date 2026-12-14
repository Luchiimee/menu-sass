// Avisos de Snappy a los dueños (SuperAdmin → Avisos), por notificación push a la app Android.
//   GET  ?audience=all|trialing|light|go|plus → { preview: { restaurants, devices }, history: [...] }
//   POST (form) title, body, audience, screen?, image? → manda el aviso y lo guarda en snappy_announcements
// Solo admins del panel interno (hasAdminSnappyAccess). Va por el canal "novedades" de la app (prioridad normal,
// silenciable aparte del de pedidos). Le llega solo a quien tiene la app instalada y la sesión iniciada.
// Los logs llevan solo códigos cortos: nunca correos ni datos de locales.

import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-server';
import { hasAdminSnappyAccess } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { sendFcm } from '@/lib/fcm';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const AUDIENCES = ['all', 'trialing', 'light', 'go', 'plus'] as const;
const SCREENS = ['cupones', 'pagos', 'personalizar', 'productos', 'plan', 'reservas'] as const;
type Audience = (typeof AUDIENCES)[number];
const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_IMAGE_BYTES = 1024 * 1024;
// Locales a los que se les manda: los que siguen usando Snappy (no los cancelados ni pausados)
const LIVE_STATUSES = ['active', 'authorized', 'trialing', 'past_due'];

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { error: NextResponse.json({ error: 'No autenticado' }, { status: 401, headers: NO_STORE }) };
  if (!hasAdminSnappyAccess(user.email)) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 403, headers: NO_STORE }) };
  return { user };
}

// Tokens de los celulares de los dueños de los locales de esa audiencia
async function resolveAudience(audience: Audience) {
  const db = getSupabaseAdmin();
  let q = db.from('restaurants').select('id, user_id, subscription_plan, subscription_status').in('subscription_status', LIVE_STATUSES);
  if (audience === 'trialing') q = q.eq('subscription_status', 'trialing');
  else if (audience !== 'all') q = q.eq('subscription_plan', audience);
  const { data: rests, error } = await q.limit(5000);
  if (error) throw new Error(`restaurants ${error.code ?? ''}`);
  const userIds = Array.from(new Set((rests ?? []).map((r) => r.user_id).filter(Boolean))) as string[];
  if (userIds.length === 0) return { restaurants: 0, tokens: [] as string[] };
  const { data: rows, error: e2 } = await db.from('fcm_tokens').select('token, user_id').in('user_id', userIds);
  if (e2) throw new Error(`fcm_tokens ${e2.code ?? ''}`);
  const withApp = new Set((rows ?? []).map((r) => r.user_id));
  const restaurants = (rests ?? []).filter((r) => withApp.has(r.user_id)).length;
  const tokens = Array.from(new Set((rows ?? []).map((r) => r.token as string)));
  return { restaurants, tokens };
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const a = req.nextUrl.searchParams.get('audience') ?? 'all';
  const audience: Audience = (AUDIENCES as readonly string[]).includes(a) ? (a as Audience) : 'all';
  try {
    const { restaurants, tokens } = await resolveAudience(audience);
    const { data: history } = await getSupabaseAdmin()
      .from('snappy_announcements')
      .select('id, title, body, audience, screen, image_url, restaurants, devices, delivered, created_at')
      .order('created_at', { ascending: false })
      .limit(30);
    return NextResponse.json({ preview: { restaurants, devices: tokens.length }, history: history ?? [] }, { headers: NO_STORE });
  } catch (err) {
    console.error('[admin/announcements] get', (err as Error).message);
    return NextResponse.json({ error: 'error_datos' }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  // Viene como formulario: los campos de texto y, opcional, una imagen que se ve al desplegar la notificación
  const form = await req.formData().catch(() => null);
  const title = String(form?.get('title') ?? '').trim();
  const text = String(form?.get('body') ?? '').trim();
  const audience = String(form?.get('audience') ?? 'all');
  const screen = form?.get('screen') ? String(form.get('screen')) : null;
  const image = form?.get('image');
  const imageFile = image instanceof File && image.size > 0 ? image : null;
  if (!title || title.length > 65) return NextResponse.json({ error: 'El título tiene que tener entre 1 y 65 caracteres.' }, { status: 400, headers: NO_STORE });
  if (!text || text.length > 240) return NextResponse.json({ error: 'El mensaje tiene que tener entre 1 y 240 caracteres.' }, { status: 400, headers: NO_STORE });
  if (!(AUDIENCES as readonly string[]).includes(audience)) return NextResponse.json({ error: 'Audiencia inválida.' }, { status: 400, headers: NO_STORE });
  if (screen !== null && !(SCREENS as readonly string[]).includes(screen)) return NextResponse.json({ error: 'Pantalla inválida.' }, { status: 400, headers: NO_STORE });
  if (imageFile && !IMAGE_TYPES[imageFile.type]) return NextResponse.json({ error: 'La imagen tiene que ser JPG, PNG o WEBP.' }, { status: 400, headers: NO_STORE });
  if (imageFile && imageFile.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: 'La imagen pesa más de 1 MB.' }, { status: 400, headers: NO_STORE });

  try {
    const { restaurants, tokens } = await resolveAudience(audience as Audience);
    if (tokens.length === 0) return NextResponse.json({ error: 'Nadie de esa audiencia tiene la app instalada.' }, { status: 400, headers: NO_STORE });

    let imageUrl: string | null = null;
    if (imageFile) {
      const path = `announcements/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${IMAGE_TYPES[imageFile.type]}`;
      const { error: upErr } = await getSupabaseAdmin().storage.from('images')
        .upload(path, Buffer.from(await imageFile.arrayBuffer()), { contentType: imageFile.type, upsert: false });
      if (upErr) throw new Error('upload');
      imageUrl = getSupabaseAdmin().storage.from('images').getPublicUrl(path).data.publicUrl;
    }

    const data: Record<string, string> = { type: 'announcement', title, body: text };
    if (screen) data.screen = screen;
    if (imageUrl) data.image = imageUrl;
    const result = await sendFcm(tokens, data, { channel: 'novedades' });
    if (result.skipped) return NextResponse.json({ error: 'Falta configurar Firebase (FIREBASE_SERVICE_ACCOUNT).' }, { status: 503, headers: NO_STORE });
    if (result.invalid.length > 0) await getSupabaseAdmin().from('fcm_tokens').delete().in('token', result.invalid);

    await getSupabaseAdmin().from('snappy_announcements').insert({
      title, body: text, audience, screen, image_url: imageUrl, restaurants, devices: tokens.length, delivered: result.sent, created_by: auth.user.email ?? null,
    });
    return NextResponse.json({ ok: true, restaurants, devices: tokens.length, delivered: result.sent }, { headers: NO_STORE });
  } catch (err) {
    console.error('[admin/announcements] post', (err as Error).message);
    return NextResponse.json({ error: 'No se pudo mandar el aviso.' }, { status: 500, headers: NO_STORE });
  }
}
