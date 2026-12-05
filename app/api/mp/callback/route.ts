// GET /api/mp/callback — vuelta del OAuth de Mercado Pago.
// Valida el state (existe, un solo uso, < 10 min, del usuario de la sesión),
// canjea el code con PKCE, guarda los tokens CIFRADOS y vuelve a /dashboard/pagos.
// Nunca loguea ni devuelve tokens.

import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-server';
import { requirePlan } from '@/lib/planAccess';
import { canUseMpConnect } from '@/lib/access';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { encrypt } from '@/lib/crypto';
import {
  MP_USERS_ME_URL, OAUTH_STATE_TTL_MS, expiresAtFrom, getOAuthConfig, requestMpToken,
} from '@/lib/mpOAuth';

export const dynamic = 'force-dynamic';

function back(req: Request, result: 'connected' | 'error', reason?: string, fromApp = false) {
  const qs = result === 'connected' ? 'mp=connected' : `mp=error&reason=${reason ?? 'unknown'}`;
  // Conexión iniciada desde la app de Android: se muestra una página para volver a la app
  return NextResponse.redirect(new URL(`${fromApp ? '/mp-listo' : '/dashboard/pagos'}?${qs}`, req.url));
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const code = params.get('code');
  const state = params.get('state');
  const mpError = params.get('error');

  const sessionUser = await getSessionUser();

  // El state se consume siempre (un solo uso), aunque el usuario haya cancelado.
  let stateRow: { restaurant_id: string; user_id: string; code_verifier: string; created_at: string; source: string | null } | null = null;
  if (state) {
    const { data, error } = await getSupabaseAdmin()
      .from('mp_oauth_states')
      .delete()
      .eq('state', state)
      .select('restaurant_id, user_id, code_verifier, created_at, source')
      .maybeSingle();
    if (error) {
      console.error('[mp/callback] error leyendo state:', error.message);
      return back(req, 'error', 'state', !sessionUser);
    }
    stateRow = data;
  }
  const fromApp = stateRow?.source === 'app';

  // Web: hace falta la sesión del navegador. App: el navegador (pestaña de Chrome) no tiene la
  // sesión de la web; alcanza con el state, que la app pidió autenticada (/api/mp/connect-link).
  let user: { id: string; email?: string | null } | null = sessionUser;
  if (!user && fromApp && stateRow) {
    const { data } = await getSupabaseAdmin().auth.admin.getUserById(stateRow.user_id);
    user = data?.user ?? null;
  }
  if (!user) {
    if (stateRow) return back(req, 'error', 'state', fromApp);
    return NextResponse.redirect(new URL('/login', req.url));
  }

  // Disponibilidad (lib/access.ts): antes de llamar a MP
  if (!canUseMpConnect(user.email ?? undefined)) return back(req, 'error', 'no_disponible', fromApp);

  if (mpError) {
    console.error(`[mp/callback] MP devolvió error: ${mpError.slice(0, 80)}`);
    return back(req, 'error', 'denied', fromApp);
  }
  if (!code || !stateRow) return back(req, 'error', 'state', fromApp);
  if (stateRow.user_id !== user.id) {
    console.error('[mp/callback] state de otro usuario');
    return back(req, 'error', 'state', fromApp);
  }
  if (Date.now() - new Date(stateRow.created_at).getTime() > OAUTH_STATE_TTL_MS) {
    return back(req, 'error', 'expired', fromApp);
  }

  const access = await requirePlan(user.id, ['go', 'plus']);
  if (!access.ok) return back(req, 'error', access.reason === 'plan' ? 'plan' : 'account', fromApp);
  if (access.restaurant.id !== stateRow.restaurant_id) {
    console.error('[mp/callback] el state no corresponde al restaurante del usuario');
    return back(req, 'error', 'state', fromApp);
  }

  const config = getOAuthConfig();
  if (!config) {
    console.error('[mp/callback] faltan variables MP_OAUTH_*');
    return back(req, 'error', 'config', fromApp);
  }

  // Canje del code (PKCE)
  const token = await requestMpToken({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUri,
    code_verifier: stateRow.code_verifier,
  });
  if (!token.ok) {
    console.error(`[mp/callback] canje falló: ${token.detail}`);
    return back(req, 'error', 'exchange', fromApp);
  }

  // Datos de la cuenta: solo id y nickname/email
  let mpUserId: string | null = token.data.user_id != null ? String(token.data.user_id) : null;
  let mpNickname: string | null = null;
  try {
    const me = await fetch(MP_USERS_ME_URL, {
      headers: { Authorization: `Bearer ${token.data.access_token}` },
      cache: 'no-store',
    });
    if (me.ok) {
      const profile = await me.json();
      mpUserId = profile?.id != null ? String(profile.id) : mpUserId;
      mpNickname = profile?.nickname || profile?.email || null;
    } else {
      console.error(`[mp/callback] /users/me http=${me.status}`);
    }
  } catch (err: any) {
    console.error('[mp/callback] /users/me falló:', err?.message);
  }

  let accessEnc: string;
  let refreshEnc: string;
  try {
    accessEnc = encrypt(token.data.access_token);
    refreshEnc = encrypt(token.data.refresh_token);
  } catch (err: any) {
    console.error('[mp/callback] no se pudo cifrar:', err?.message);
    return back(req, 'error', 'config', fromApp);
  }

  const now = new Date().toISOString();
  const { error: saveError } = await getSupabaseAdmin()
    .from('restaurant_mp_credentials')
    .upsert(
      {
        restaurant_id: access.restaurant.id,
        mp_user_id: mpUserId,
        mp_nickname: mpNickname,
        access_token_enc: accessEnc,
        refresh_token_enc: refreshEnc,
        expires_at: expiresAtFrom(token.data.expires_in),
        status: 'connected',
        connected_at: now,
        updated_at: now,
        last_error: null,
      },
      { onConflict: 'restaurant_id' }
    );
  if (saveError) {
    console.error('[mp/callback] no se pudieron guardar las credenciales:', saveError.message);
    return back(req, 'error', 'save', fromApp);
  }

  return back(req, 'connected', undefined, fromApp);
}
