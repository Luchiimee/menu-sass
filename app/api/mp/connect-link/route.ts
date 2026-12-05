// POST /api/mp/connect-link — para la app de Android. Igual que GET /api/mp/connect, pero
// autenticado con "Authorization: Bearer <token de Supabase>" (la app no tiene la cookie de
// la web) y devuelve la URL de Mercado Pago en JSON en vez de redirigir.
// El state queda marcado source='app': la vuelta (/api/mp/callback) lo acepta aunque el
// navegador no tenga sesión, porque el state es aleatorio, de un solo uso, vence en 10
// minutos y está atado al usuario y al local que lo pidieron.

import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-server';
import { requirePlan } from '@/lib/planAccess';
import { canUseMpConnect } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  MP_AUTH_URL, OAUTH_STATE_TTL_MS, createPkcePair, createState, getOAuthConfig,
} from '@/lib/mpOAuth';

export const dynamic = 'force-dynamic';

const fail = (reason: string, status = 400) => NextResponse.json({ error: reason }, { status });

export async function POST() {
  const user = await getSessionUser();
  if (!user) return fail('no_autenticado', 401);
  if (!canUseMpConnect(user.email)) return fail('no_disponible', 403);

  const access = await requirePlan(user.id, ['go', 'plus']);
  if (!access.ok) return fail(access.reason === 'plan' ? 'plan' : 'account', 403);

  const config = getOAuthConfig();
  if (!config) {
    console.error('[mp/connect-link] faltan variables MP_OAUTH_*');
    return fail('config', 500);
  }

  const supabase = getSupabaseAdmin();
  await supabase
    .from('mp_oauth_states')
    .delete()
    .lt('created_at', new Date(Date.now() - OAUTH_STATE_TTL_MS).toISOString());

  const state = createState();
  const { verifier, challenge } = createPkcePair();
  const { error } = await supabase.from('mp_oauth_states').insert({
    state,
    restaurant_id: access.restaurant.id,
    user_id: user.id,
    code_verifier: verifier,
    source: 'app',
  });
  if (error) {
    console.error('[mp/connect-link] no se pudo guardar el state:', error.message);
    return fail('state', 500);
  }

  const url = new URL(MP_AUTH_URL);
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('platform_id', 'mp');
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');

  return NextResponse.json({ url: url.toString() });
}
