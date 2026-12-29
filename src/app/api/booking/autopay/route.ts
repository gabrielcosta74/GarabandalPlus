import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '../../../../lib/auth-utils';
import { autopayMessage } from '../../../../lib/booking-autopay-messages';
import { inferRequestLocale } from '../../../../lib/locale-routing';
import { getPrivatePilgrimageTestUserId, type PrivateTestPilgrimage } from '../../../../lib/pilgrimage-private-test';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { AutopayError, changeAutopayCard, payWithSavedCard, stopAutopay } from '../../../../lib/reduniq/booking-autopay';
import { supabaseServer } from '../../../../lib/supabase';

export const runtime = 'nodejs';

/** Trocar o cartão, pagar já com ele ou desligar. Só a dona da inscrição, ou quem tem a ligação privada. */
export async function POST(request: Request) {
  const isEn = inferRequestLocale(request) === 'en';
  const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
  if (!supabaseServer) return fail(isEn ? 'Unavailable right now.' : 'Indisponível de momento.', 503);
  if (!checkRateLimit(request, { keyPrefix: 'booking-autopay', max: 12, windowMs: 60_000 }).allowed) {
    return fail(isEn ? 'Too many attempts. Wait a minute.' : 'Demasiadas tentativas. Espera um minuto.', 429);
  }
  const body = await request.json().catch(() => null);
  const bookingId = typeof body?.bookingId === 'string' ? body.bookingId : '';
  const token = typeof body?.token === 'string' ? body.token : '';
  const notFound = () => fail(isEn ? 'Registration not found.' : 'Inscrição não encontrada.', 404);
  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) return notFound();

  try {
    const { data: booking, error } = await supabaseServer.from('bookings')
      .select('id, user_id, view_token, pilgrimage:pilgrimages(pricing_config)').eq('id', bookingId).maybeSingle();
    if (error) throw error;
    const session = await createSupabaseServerClient();
    const { data: { user } } = await session.auth.getUser();
    if (!booking || (user?.id !== booking.user_id && !(token && booking.view_token === token))) return notFound();
    const testUser = getPrivatePilgrimageTestUserId(booking.pilgrimage as unknown as PrivateTestPilgrimage | null);
    if (testUser && user?.id !== testUser) return notFound();

    switch (body?.action) {
      case 'change_card':
        return NextResponse.json({ url: await changeAutopayCard(supabaseServer, bookingId, isEn ? 'en' : 'pt') });
      case 'pay_now':
        return NextResponse.json({ ok: true, confirming: !await payWithSavedCard(supabaseServer, bookingId, Number(body?.amountToPay)) });
      case 'stop':
        return NextResponse.json({ ok: true, stopping: !await stopAutopay(supabaseServer, bookingId, 'pilgrim') });
      default:
        return fail(isEn ? 'Invalid request.' : 'Pedido inválido.', 400);
    }
  } catch (problem) {
    if (problem instanceof AutopayError) return fail(autopayMessage(problem.code, isEn), problem.code === 'unavailable' ? 502 : 409);
    console.error('[booking/autopay]', bookingId, problem instanceof Error ? problem.message : problem);
    // Depois de «Pagar já» pode ter havido cobrança: nunca convidar a repetir sem ver o estado.
    return fail(isEn ? 'Something went wrong. Refresh the page before trying again.' : 'Alguma coisa correu mal. Atualiza a página antes de tentar outra vez.', 500);
  }
}
