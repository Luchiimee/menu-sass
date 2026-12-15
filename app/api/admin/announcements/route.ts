// Avisos de Snappy a los dueños (SuperAdmin → Avisos), por notificación push a la app Android.
//   GET  ?audience=all|trialing|light|go|plus → { preview: { restaurants, devices }, history: [...] }
//   POST (form) title, body, audience, screen?, image?, send_at? → manda el aviso ya, o lo deja programado si viene
//        send_at (ISO, futuro). Los programados los manda /api/cron/announcements (pg_cron cada 5 minutos).
//   DELETE ?id= → cancela un aviso programado que todavía no salió
// Solo admins del panel interno (hasAdminSnappyAccess). Le llega solo a quien tiene la app instalada y la sesión iniciada.
// Los logs llevan solo códigos cortos: nunca correos ni datos de locales.

import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-server';
import { hasAdminSnappyAccess } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { AUDIENCES, SCREENS, type Audience, resolveAudience, deliverAnnouncement } from '@/lib/announcements';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_IMAGE_BYTES = 1024 * 1024;
const MIN_LEAD_MS = 5 * 60 * 1000;            // programar con al menos 5 minutos
const MAX_LEAD_MS = 60 * 24 * 60 * 60 * 1000; // y hasta 60 días

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: NO_STORE });

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { error: bad('No autenticado', 401) };
  if (!hasAdminSnappyAccess(user.email)) return { error: bad('No autorizado', 403) };
  return { user };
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
      .select('id, title, body, audience, screen, image_url, status, send_at, sent_at, restaurants, devices, delivered, created_at')
      .neq('status', 'canceled')
      .order('created_at', { ascending: false })
      .limit(30);
    return NextResponse.json({ preview: { restaurants, devices: tokens.length }, history: history ?? [] }, { headers: NO_STORE });
  } catch (err) {
    console.error('[admin/announcements] get', (err as Error).message);
    return bad('error_datos', 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const form = await req.formData().catch(() => null);
  const title = String(form?.get('title') ?? '').trim();
  const text = String(form?.get('body') ?? '').trim();
  const audience = String(form?.get('audience') ?? 'all');
  const screen = form?.get('screen') ? String(form.get('screen')) : null;
  const sendAtRaw = form?.get('send_at') ? String(form.get('send_at')) : null;
  const image = form?.get('image');
  const imageFile = image instanceof File && image.size > 0 ? image : null;

  if (!title || title.length > 65) return bad('El título tiene que tener entre 1 y 65 caracteres.');
  if (!text || text.length > 240) return bad('El mensaje tiene que tener entre 1 y 240 caracteres.');
  if (!(AUDIENCES as readonly string[]).includes(audience)) return bad('Audiencia inválida.');
  if (screen !== null && !(SCREENS as readonly string[]).includes(screen)) return bad('Pantalla inválida.');
  if (imageFile && !IMAGE_TYPES[imageFile.type]) return bad('La imagen tiene que ser JPG, PNG o WEBP.');
  if (imageFile && imageFile.size > MAX_IMAGE_BYTES) return bad('La imagen pesa más de 1 MB.');
  let sendAt: Date | null = null;
  if (sendAtRaw) {
    sendAt = new Date(sendAtRaw);
    const lead = sendAt.getTime() - Date.now();
    if (Number.isNaN(sendAt.getTime())) return bad('Fecha inválida.');
    if (lead < MIN_LEAD_MS) return bad('Programalo para dentro de 5 minutos o más.');
    if (lead > MAX_LEAD_MS) return bad('Se puede programar hasta 60 días adelante.');
  }

  try {
    const db = getSupabaseAdmin();
    let imageUrl: string | null = null;
    if (imageFile) {
      const path = `announcements/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${IMAGE_TYPES[imageFile.type]}`;
      const { error: upErr } = await db.storage.from('images')
        .upload(path, Buffer.from(await imageFile.arrayBuffer()), { contentType: imageFile.type, upsert: false });
      if (upErr) throw new Error('upload');
      imageUrl = db.storage.from('images').getPublicUrl(path).data.publicUrl;
    }
    const payload = { title, body: text, audience: audience as Audience, screen, image_url: imageUrl };

    if (sendAt) {
      const { error } = await db.from('snappy_announcements').insert({
        ...payload, status: 'scheduled', send_at: sendAt.toISOString(), created_by: auth.user.email ?? null,
      });
      if (error) throw new Error(`insert ${error.code ?? ''}`);
      return NextResponse.json({ ok: true, scheduled: true, send_at: sendAt.toISOString() }, { headers: NO_STORE });
    }

    const r = await deliverAnnouncement(payload);
    if (r.skipped) return bad('Falta configurar Firebase (FIREBASE_SERVICE_ACCOUNT).', 503);
    if (r.devices === 0) return bad('Nadie de esa audiencia tiene la app instalada.');
    await db.from('snappy_announcements').insert({
      ...payload, status: 'sent', sent_at: new Date().toISOString(),
      restaurants: r.restaurants, devices: r.devices, delivered: r.delivered, created_by: auth.user.email ?? null,
    });
    return NextResponse.json({ ok: true, restaurants: r.restaurants, devices: r.devices, delivered: r.delivered }, { headers: NO_STORE });
  } catch (err) {
    console.error('[admin/announcements] post', (err as Error).message);
    return bad('No se pudo mandar el aviso.', 500);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return bad('Falta el aviso.');
  const { data, error } = await getSupabaseAdmin()
    .from('snappy_announcements').update({ status: 'canceled' })
    .eq('id', id).eq('status', 'scheduled').select('id');
  if (error) return bad('No se pudo cancelar.', 500);
  if (!data || data.length === 0) return bad('Ese aviso ya salió o no existe.', 409);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
