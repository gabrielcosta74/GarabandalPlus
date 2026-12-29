import { NextResponse } from 'next/server';

import { guardAdmin } from '../../../../../../../lib/logistics-crud';
import { groupRemoved, tracesOf, type BookingTrace, type RemovedDocument } from '../../../../../../../lib/logistics/withdrawals';
import { supabaseServer } from '../../../../../../../lib/supabase';

/**
 * Reservas eliminadas que tinham pagamentos já faturados.
 *
 * O pagamento foi apagado com a reserva, mas a fatura guardou uma cópia dele, e
 * os contactos do marketing guardaram a viagem. Só leitura: quem confirma o que
 * ficou é o admin.
 */
export const dynamic = 'force-dynamic';

const PAGE = 1000;
const plain = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** O PostgREST corta aos 1000: lê tudo, página a página. */
async function all<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
    const rows: T[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await read(from, from + PAGE - 1);
        if (error) throw error;
        const page = (data || []) as T[];
        rows.push(...page);
        if (page.length < PAGE) return rows;
    }
}

export async function GET(req: Request, { params }: { params: Promise<{ pilgrimageId: string }> }) {
    const denied = await guardAdmin(req);
    if (denied) return denied;
    const db = supabaseServer!;
    const { pilgrimageId } = await params;
    try {
        type Manual = { number: string; gross: number | string; doc_date: string; name: string | null };
        const [documents, links, manual, trip] = await Promise.all([
            all<RemovedDocument>((from, to) => db.from('factpt_documents')
                .select('source_id,factpt_number,amount,payment_confirmed_at,source_snapshot,customer:fiscal_snapshot->customer->>name')
                .eq('environment', 'production').eq('source_table', 'pilgrimage_payments').eq('status', 'issued')
                .order('id').range(from, to)),
            all<BookingTrace>((from, to) => db.from('marketing_contact_links')
                .select('source_table,source_id,source_label,metadata').in('source_table', ['bookings', 'pilgrims'])
                .order('id').range(from, to)),
            // Faturas passadas à mão no FACT.pt, que a app não sabe a que se referem.
            all<Manual>((from, to) => db.from('factpt_remote_documents')
                .select('number,gross,doc_date,name:client_snapshot->>name').is('identifier_id', null)
                .like('number', '%D/%').gte('gross', 100).order('remote_id').range(from, to)),
            db.from('pilgrimages').select('title').eq('id', pilgrimageId).single(),
        ]);
        if (trip.error) throw trip.error;
        const here = String(trip.data.title || '').trim();
        const existing = async (table: string, column: string, ids: string[]) => {
            const found = new Set<string>();
            for (let i = 0; i < ids.length; i += 150) {
                const { data, error } = await db.from(table).select(column).in(column, ids.slice(i, i + 150));
                if (error) throw error;
                for (const row of (data || []) as unknown as Record<string, string>[]) found.add(String(row[column]));
            }
            return found;
        };
        const ids = [...new Set(documents.map((d) => d.source_snapshot?.booking_id).filter((id): id is string => !!id))];
        const orphans = documents.filter((d) => d.source_snapshot?.booking_id);
        const [bookings, saved, payments] = await Promise.all([
            existing('bookings', 'id', ids),
            existing('pilgrimage_withdrawals', 'booking_id', ids),
            existing('pilgrimage_payments', 'id', orphans.map((d) => d.source_id)),
        ]);
        const traces = tracesOf(links);
        const removed = groupRemoved(
            // Um pagamento que passou para outra reserva já não está perdido.
            orphans.filter((d) => !payments.has(d.source_id)),
            new Set([...bookings, ...saved]),
        )
            .map((item) => ({ ...item, trace: traces.get(item.bookingId) }))
            // As de outra viagem aparecem nas contas dessa viagem.
            .filter((item) => !item.trace?.title || item.trace.title === here);

        // Quem se voltou a inscrever pode ter levado o dinheiro consigo.
        type Other = {
            user_id: string;
            pilgrimage_id: string;
            paid_amount: number | null;
            pilgrimages: { title: string } | { title: string }[] | null;
            pilgrimage_payments: { amount: number; status: string; notes: string | null }[] | null;
        };
        const users = [...new Set(removed.map((item) => item.userId).filter((id): id is string => !!id))];
        const { data, error } = users.length
            ? await db.from('bookings')
                .select('user_id,pilgrimage_id,paid_amount,pilgrimages(title),pilgrimage_payments(amount,status,notes)').in('user_id', users)
            : { data: [], error: null };
        if (error) throw error;
        const others = (data || []) as unknown as Other[];

        return NextResponse.json({
            removed: removed.map(({ userId, charged, trace, ...item }) => {
                const mine = others.filter((other) => other.user_id === userId);
                const moved = mine.some((other) => other.pilgrimage_payments?.some(
                    (payment) => payment.status === 'verified' && /cr[eé]dito transferido/i.test(payment.notes || ''),
                ));
                return {
                    ...item,
                    // A cópia da reserva também conta o que foi pago antes de a app passar faturas.
                    paid: Math.max(item.paid, trace?.paid || 0),
                    people: Math.max(1, trace?.people.size || 0),
                    state: moved ? 'moved' : !trace?.title ? 'unknown' : mine.some((other) => other.pilgrimage_id === pilgrimageId) ? 'again' : 'left',
                    others: mine.map((other) => ({
                        title: (Array.isArray(other.pilgrimages) ? other.pilgrimages[0] : other.pilgrimages)?.title?.trim() || '',
                        paid: Number(other.paid_amount || 0),
                    })),
                    extra: manual
                        .filter((doc) => doc.name && plain(doc.name) === plain(item.name)
                            && !!item.first && doc.doc_date >= item.first
                            && !charged.some((amount) => Math.abs(amount - Number(doc.gross)) < 0.01))
                        .map((doc) => ({ number: doc.number, amount: Number(doc.gross) })),
                };
            }),
        });
    } catch (error) {
        console.error('[logistics/withdrawals/found]', error);
        return NextResponse.json({ error: 'Não foi possível procurar as reservas eliminadas.' }, { status: 500 });
    }
}
