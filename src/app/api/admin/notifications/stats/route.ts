
import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../../lib/supabase';
import { getAdminCounts } from '../../../../../lib/admin-notifications';
import { bookingId, paymentActivity, type BookingSummary } from '../../../../../lib/admin-dashboard/payment-activity';
import { noticeMethods } from '../../../../../lib/admin-dashboard/notification-methods';
import { verifyAdmin } from '../../../../../lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
    if (!supabaseServer) {
        return NextResponse.json({
            counts: { orders: 0, members: 0, bookings: 0, factpt: 0, unreadNotifications: 0 },
            notifications: []
        });
    }

    try {
        const { authorized, error: authError } = await verifyAdmin(req);
        if (!authorized) {
            const status = authError === 'Forbidden: Not an Admin' ? 403 : 401;
            return NextResponse.json({ error: authError || 'Unauthorized' }, { status });
        }

        // Use a helper function (logic centralization)
        const counts = await getAdminCounts();

        // Fetch recent unread/read notifications
        const { data: notifications, error } = await supabaseServer
            .from('admin_notifications')
            .select('id,type,title,message,link,created_at,read_at,dedupe_key')
            .order('created_at', { ascending: false })
            .limit(20);
        if (error) throw error;

        // Older payment events store an obsolete booking URL. Resolve the parent in one batch.
        const ids = [...new Set(notifications.map(n => bookingId(n.link)).filter((id): id is string => !!id))];
        const trips = new Map<string, BookingSummary>();
        if (ids.length) {
            const { data, error: bookingError } = await supabaseServer
                .from('bookings')
                .select('id,pilgrimage_id,pilgrimage:pilgrimages(title,start_date),pilgrims(full_name,created_at),payments:pilgrimage_payments(external_reference,payment_intent_id,billing_name,amount,method,transaction_id)')
                .in('id', ids)
                .returns<BookingSummary[]>();
            if (bookingError) console.error('Booking summaries unavailable:', bookingError.message);
            for (const booking of data || []) trips.set(booking.id, booking);
        }
        const extras = await noticeMethods(supabaseServer, notifications);
        const items = notifications.map(({ dedupe_key, ...n }) => {
            const id = bookingId(n.link);
            if (!id) return { ...n, ...extras.get(n.id) };
            const booking = trips.get(id);
            if (!booking) return { ...n, link: '/admin/transacoes' };
            return { ...n, ...paymentActivity(booking, dedupe_key, n.message) };
        });

        return NextResponse.json({
            counts: {
                ...counts,
                unreadNotifications: (notifications || []).filter(n => !n.read_at).length
            },
            notifications: items
        }, { headers: { "Cache-Control": "private, no-store" } });

    } catch (err) {
        console.error('Error fetching admin stats:', err);
        return NextResponse.json({ error: 'Atividade indisponível.' }, { status: 503 });
    }
}
