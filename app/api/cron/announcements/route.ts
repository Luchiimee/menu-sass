// Manda los avisos programados que ya vencieron (SuperAdmin → Avisos → Programar).
// Lo llama pg_cron en Supabase cada 5 minutos (job "snappy-announcements", docs/sql/46) con su propia clave:
// Vercel Hobby solo permite crons diarios. Clave aparte (ANNOUNCEMENTS_CRON_SECRET) para no guardar CRON_SECRET en la base.
// Cada aviso se "toma" con un update condicional (scheduled → sending), así dos corridas no lo mandan dos veces.

import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { deliverAnnouncement, type Audience } from '@/lib/announcements';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const secret = process.env.ANNOUNCEMENTS_CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = getSupabaseAdmin();
  const { data: due, error } = await db.from('snappy_announcements')
    .update({ status: 'sending' })
    .eq('status', 'scheduled').lte('send_at', new Date().toISOString())
    .select('id, title, body, audience, screen, image_url');
  if (error) {
    console.error('[cron/announcements] code=CLAIM_FAILED');
    return NextResponse.json({ error: 'claim_failed' }, { status: 500 });
  }
  let sent = 0;
  for (const a of due ?? []) {
    try {
      const r = await deliverAnnouncement({ ...a, audience: a.audience as Audience });
      await db.from('snappy_announcements').update({
        status: r.skipped ? 'failed' : 'sent', sent_at: new Date().toISOString(),
        restaurants: r.restaurants, devices: r.devices, delivered: r.delivered,
      }).eq('id', a.id);
      if (!r.skipped) sent++;
    } catch (err) {
      console.error('[cron/announcements] code=SEND_FAILED', (err as Error).message);
      await db.from('snappy_announcements').update({ status: 'failed' }).eq('id', a.id);
    }
  }
  return NextResponse.json({ ok: true, due: due?.length ?? 0, sent });
}
