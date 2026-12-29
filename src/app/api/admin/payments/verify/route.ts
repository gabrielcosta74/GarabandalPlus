import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../../lib/supabase';

import { verifyAdmin } from '../../../../../lib/admin-auth';
import { logAdminAction } from '../../../../../lib/admin-logger';
import { syncBookingAutopay } from '../../../../../lib/reduniq/booking-autopay';

export async function POST(req: Request) {
    try {
        if (!supabaseServer) {
            return NextResponse.json({ error: 'Servidor Supabase indisponível.' }, { status: 500 });
        }

        // 1. Verify admin status
        const { authorized, user, error: authError } = await verifyAdmin(req);
        if (!authorized || !user) {
            return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
        }

        const body = await req.json();
        const { paymentId, bookingId, amount, label } = body;
        console.log(`🚀 [API] Processing Verification for Payment: ${paymentId}, Booking: ${bookingId}, Amount: ${amount}`);

        if (!paymentId || !bookingId) {
            return NextResponse.json({ error: 'Faltam dados: paymentId ou bookingId.' }, { status: 400 });
        }

        // 2. Fetch the payment to verify it exists
        const { data: payment, error: fetchError } = await supabaseServer
            .from('pilgrimage_payments')
            .select('amount, status, notes')
            .eq('id', paymentId)
            .single();

        if (fetchError || !payment) {
            console.error("❌ [API] Payment not found:", fetchError);
            return NextResponse.json({ error: 'Pagamento não encontrado.' }, { status: 404 });
        }

        // 3. Update payment status to verified
        const updateData: any = {
            status: 'verified',
            verified_at: new Date().toISOString(),
            verified_by: user.id,
        };

        // Admin can override the amount
        if (amount !== undefined && amount !== null && amount !== '') {
            updateData.amount = Number(amount);
        }

        // Append label to notes if provided
        if (label) {
            const currentNotes = payment.notes || '';
            updateData.notes = currentNotes ? `${currentNotes} | ${label}` : label;
        }

        console.log("🚀 [API] Updating Payment...", updateData);
        const { data: updatedPayment, error: updatePayError } = await supabaseServer
            .from('pilgrimage_payments')
            .update(updateData)
            .eq('id', paymentId)
            .select('id, status, amount')
            .single();

        if (updatePayError || !updatedPayment) {
            console.error('❌ [API] Error verifying payment:', updatePayError);
            return NextResponse.json({ error: 'Erro ao validar pagamento.' }, { status: 500 });
        }

        // 4. Recalculate and update booking paid_amount
        console.log("🚀 [API] Recalculating Booking Total...");
        const { data: allPayments, error: allPaymentsError } = await supabaseServer
            .from('pilgrimage_payments')
            .select('amount')
            .eq('booking_id', bookingId)
            .in('status', ['verified', 'succeeded', 'paid', 'manual']); // Include all valid statuses

        if (allPaymentsError) {
            console.error('❌ [API] Error fetching all payments:', allPaymentsError);
            return NextResponse.json({ error: 'Erro ao recalcular total da reserva.' }, { status: 500 });
        }

        const totalPaid = allPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        console.log(`🚀 [API] New Total Paid for Booking ${bookingId}: ${totalPaid}`);

        const { data: bookingData, error: bookingDataError } = await supabaseServer
            .from('bookings')
            .select('id, pilgrimage_id, status, total_amount, pilgrimage:pilgrimages(deposit_value)')
            .eq('id', bookingId)
            .single();

        if (bookingDataError || !bookingData) {
            console.error('❌ [API] Error fetching booking for status update:', bookingDataError);
            return NextResponse.json({ error: 'Erro ao carregar dados da reserva.' }, { status: 500 });
        }

        const { count: pilgrimsCount } = await supabaseServer
            .from('pilgrims')
            .select('id', { count: 'exact', head: true })
            .eq('booking_id', bookingId);

        const depositValue = Number((bookingData.pilgrimage as any)?.deposit_value || 0);
        const requiredDeposit = depositValue * Math.max(1, Number(pilgrimsCount || 1));
        const totalAmount = Number((bookingData as any)?.total_amount || 0);
        const isDepositPaid = totalPaid >= (requiredDeposit - 0.01);
        const isFullyPaid = totalAmount > 0 && totalPaid >= (totalAmount - 0.01);
        const nextStatus = (isDepositPaid || isFullyPaid) ? 'confirmed' : 'pending';

        const bookingUpdates: Record<string, any> = {
            paid_amount: totalPaid,
            status: nextStatus,
            updated_at: new Date().toISOString(),
        };
        if (isDepositPaid || isFullyPaid) {
            bookingUpdates.deposit_confirmed_at = new Date().toISOString();
        }

        const { error: updateBookingError } = await supabaseServer
            .from('bookings')
            .update(bookingUpdates)
            .eq('id', bookingId);

        if (updateBookingError) {
            console.error('❌ [API] Error updating booking:', updateBookingError);
            return NextResponse.json({ error: 'Erro ao atualizar total da reserva.' }, { status: 500 });
        }

        if (bookingData.pilgrimage_id) {
            const { error: vacancySyncError } = await supabaseServer
                .rpc('recalculate_pilgrimage_vacancies', { p_pilgrimage_id: bookingData.pilgrimage_id });
            if (vacancySyncError) {
                console.error('❌ [API] Error syncing vacancies after payment verify:', vacancySyncError);
            }
        }

        console.log("🚀 [API] Success!");
        await logAdminAction(user.email, 'VERIFY_PAYMENT', { paymentId, bookingId, totalPaid }, paymentId);
        await syncBookingAutopay(supabaseServer, bookingId);
        return NextResponse.json({ success: true, totalPaid, payment: updatedPayment });

    } catch (error: any) {
        console.error('❌ [API] Critical error in admin/payments/verify:', error);
        return NextResponse.json({ error: 'Erro interno no servidor: ' + error.message }, { status: 500 });
    }
}
