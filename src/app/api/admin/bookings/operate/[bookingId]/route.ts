import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../../../lib/supabase';
import { verifyAdmin } from '../../../../../../lib/admin-auth';
import { logAdminAction } from '../../../../../../lib/admin-logger';
import { liveAutopayId, reconcileAutopay } from '../../../../../../lib/reduniq/booking-autopay';

/**
 * DELETE /api/admin/bookings/[bookingId]
 * 
 * Deletes a booking and all associated data (pilgrims, payments).
 * Protected: Admin only (via middleware/session check).
 *
 * With a body `{ withdrawal: { refunded } }` the person paid and gave up: what
 * stayed is written down for the trip accounts first, both or neither.
 */
export async function DELETE(
    req: Request,
    { params }: { params: Promise<{ bookingId: string }> }
) {
    const { bookingId } = await params;

    if (!supabaseServer) {
        return NextResponse.json({ error: "Server not configured" }, { status: 500 });
    }

    try {
        // 1. Verify Admin Session
        const { authorized, user, error: authError } = await verifyAdmin(req);
        if (!authorized || !user) {
            return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
        }

        const body = await req.json().catch(() => null) as { withdrawal?: { refunded?: unknown } } | null;
        const withdrawal = body?.withdrawal;
        const refunded = Number(withdrawal?.refunded ?? 0);
        if (withdrawal && (!Number.isFinite(refunded) || refunded < 0)) {
            return NextResponse.json({ error: 'O valor devolvido não é válido.' }, { status: 400 });
        }

        const { data: bookingRow, error: bookingError } = await supabaseServer
            .from('bookings')
            .select('id, pilgrimage_id')
            .eq('id', bookingId)
            .maybeSingle();

        if (bookingError) {
            return NextResponse.json({ error: bookingError.message }, { status: 500 });
        }

        const autopayId = await liveAutopayId(supabaseServer, bookingId);

        // 2. Perform Delete
        // RELIES ON CASCADE DELETE in Postgres for pilgrims and payments
        const { error } = withdrawal
            ? await supabaseServer.rpc('withdraw_booking', { p_booking: bookingId, p_refunded: refunded })
            : await supabaseServer
                .from('bookings')
                .delete()
                .eq('id', bookingId);

        if (error) {
            console.error('Error deleting booking:', error);
            if (withdrawal && (error.code === 'PGRST202' || error.code === '42883')) {
                return NextResponse.json(
                    { error: 'Ainda não é possível guardar desistências. A reserva não foi eliminada.' },
                    { status: 503 },
                );
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        // A inscrição já não existe: desmarca a prestação automática e apaga o cartão.
        // Se a Reduniq não responder agora, o cron insiste.
        if (autopayId) {
            await reconcileAutopay(supabaseServer, autopayId)
                .catch((problem) => console.error('Autopay still to stop after booking delete:', autopayId, problem));
        }

        if (bookingRow?.pilgrimage_id) {
            const { error: vacancyError } = await supabaseServer.rpc('recalculate_pilgrimage_vacancies', {
                p_pilgrimage_id: bookingRow.pilgrimage_id
            });
            if (vacancyError) {
                console.error('Error recalculating vacancies after booking delete:', vacancyError);
            }
        }

        await logAdminAction(user.email, withdrawal ? 'WITHDRAW_BOOKING' : 'DELETE_BOOKING', withdrawal ? { bookingId, refunded } : {}, bookingId);
        return NextResponse.json({ success: true });

    } catch (err: any) {
        console.error('Delete booking error:', err);
        return NextResponse.json(
            { error: err.message || 'Failed to delete booking' },
            { status: 500 }
        );
    }
}
