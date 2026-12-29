import { NextResponse } from 'next/server';
import { verifyAdmin } from '../../../../../lib/admin-auth';
import { logAdminAction } from '../../../../../lib/admin-logger';
import { stopAutopay } from '../../../../../lib/reduniq/booking-autopay';
import { supabaseServer } from '../../../../../lib/supabase';

/** Desligar as prestações automáticas de uma inscrição, a partir do painel. */
export async function POST(request: Request) {
  const { authorized, user, error } = await verifyAdmin(request);
  if (!authorized || !user) return NextResponse.json({ error: error || 'Unauthorized' }, { status: 401 });
  if (!supabaseServer) return NextResponse.json({ error: 'Servidor Supabase indisponível.' }, { status: 500 });
  const body = await request.json().catch(() => null);
  const bookingId = typeof body?.bookingId === 'string' ? body.bookingId : '';
  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) return NextResponse.json({ error: 'Inscrição inválida.' }, { status: 400 });
  try {
    const stopped = await stopAutopay(supabaseServer, bookingId, 'admin');
    await logAdminAction(user.email, 'STOP_AUTOPAY', { stopped }, bookingId);
    return NextResponse.json({ success: true, stopped });
  } catch (problem) {
    console.error('[admin/bookings/autopay]', bookingId, problem instanceof Error ? problem.message : problem);
    return NextResponse.json({ error: 'Não foi possível desligar. Tente outra vez.' }, { status: 500 });
  }
}
