// POST {cardToken} — el cliente paga desde Mi plan una diferencia de cambio de plan que quedó pendiente
// (lib/planChange.settlePendingProrate). cardToken: token armado en el navegador con el código de seguridad.

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSessionUser } from '@/lib/auth-server';
import { PLAN_CHANGE_SELECT, settlePendingProrate } from '@/lib/planChange';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: Request) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });

    const { cardToken } = await req.json().catch(() => ({}));
    const { data } = await supabase.from('restaurants').select(PLAN_CHANGE_SELECT).eq('user_id', sessionUser.id).maybeSingle();
    if (!data) return NextResponse.json({ error: 'Restaurante no encontrado' }, { status: 404 });
    const r = { ...data, owner_email: (data as any).owner_email || sessionUser.email || null };

    const result = await settlePendingProrate(supabase, r, typeof cardToken === 'string' ? cardToken : null);
    if (!result.ok) return NextResponse.json({ error: result.message, code: result.code }, { status: result.status });
    return NextResponse.json({ success: true, amount: result.amount, alreadyPaid: result.alreadyPaid });
  } catch (err: any) {
    console.error('SERVER ERROR (settle-prorate):', err?.message);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
