import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';

/**
 * Obtiene el usuario autenticado a partir de las cookies de sesión.
 * Devuelve el user de Supabase o null si no hay sesión válida.
 *
 * Usar en endpoints de API para NO confiar en el userId que venga
 * en el body: el id real es el de la sesión.
 */
export async function getSessionUser() {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
        set() {},
        remove() {},
      },
    }
  );

  const { data, error } = await supabase.auth.getUser();
  if (!error && data?.user) return data.user;

  // App de Android: no tiene cookies de la web; manda el access token de Supabase
  // en "Authorization: Bearer". Se valida contra Supabase igual que la cookie.
  return getBearerUser();
}

async function getBearerUser() {
  const auth = (await headers()).get('authorization') || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(m[1].trim());
  if (error || !data?.user) return null;
  return data.user;
}
