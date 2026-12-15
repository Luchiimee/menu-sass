// Avisos de Snappy a los dueños: a quién le llega y el envío por FCM (canal "novedades" de la app Android).
// Lo usan el panel SuperAdmin (envío inmediato) y el cron de avisos programados.
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { sendFcm } from '@/lib/fcm';

export const AUDIENCES = ['all', 'trialing', 'light', 'go', 'plus'] as const;
export const SCREENS = ['cupones', 'pagos', 'personalizar', 'productos', 'plan', 'reservas'] as const;
export type Audience = (typeof AUDIENCES)[number];

// Locales a los que se les manda: los que siguen usando Snappy (no los cancelados ni pausados)
const LIVE_STATUSES = ['active', 'authorized', 'trialing', 'past_due'];

// Tokens de los celulares de los dueños de los locales de esa audiencia
export async function resolveAudience(audience: Audience) {
  const db = getSupabaseAdmin();
  let q = db.from('restaurants').select('id, user_id').in('subscription_status', LIVE_STATUSES);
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

export type AnnouncementPayload = { title: string; body: string; audience: Audience; screen: string | null; image_url: string | null };

// Manda el aviso ya. Devuelve los números para guardar en snappy_announcements.
export async function deliverAnnouncement(a: AnnouncementPayload) {
  const { restaurants, tokens } = await resolveAudience(a.audience);
  if (tokens.length === 0) return { restaurants: 0, devices: 0, delivered: 0, skipped: false };
  const data: Record<string, string> = { type: 'announcement', title: a.title, body: a.body };
  if (a.screen) data.screen = a.screen;
  if (a.image_url) data.image = a.image_url;
  const result = await sendFcm(tokens, data, { channel: 'novedades' });
  if (result.invalid.length > 0) await getSupabaseAdmin().from('fcm_tokens').delete().in('token', result.invalid);
  return { restaurants, devices: tokens.length, delivered: result.sent, skipped: !!result.skipped };
}
