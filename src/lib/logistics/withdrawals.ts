/** Desistências: o que ficou de quem pagou e saiu. Puro, para ser testado. */

export type WithdrawalRow = {
    id: string;
    bookingId: string | null;
    name: string;
    people: number;
    paid: number;
    refunded: number;
    leftOn: string | null;
    notes: string | null;
};
export const keptOf = (rows: Pick<WithdrawalRow, 'paid' | 'refunded'>[] | null | undefined) =>
    Math.round((rows || []).reduce((sum, row) => sum + Math.max(0, row.paid - row.refunded), 0) * 100) / 100;

export type RemovedDocument = {
    source_id: string;
    factpt_number: string | null;
    payment_confirmed_at: string | null;
    source_snapshot: { booking_id?: string; user_id?: string | null; amount?: number | string; billing_name?: string | null } | null;
    customer: string | null;
    /** O que foi cobrado, já com a taxa do cartão. */
    amount?: number | string | null;
};

/** Junta por reserva as faturas de pagamentos cuja reserva já não existe. */
export function groupRemoved(documents: RemovedDocument[], known: Set<string>) {
    const groups = new Map<string, { bookingId: string; userId: string | null; name: string; paid: number; first: string | null; last: string | null; invoices: string[]; charged: number[]; seen: Set<string> }>();
    for (const doc of documents) {
        const snap = doc.source_snapshot;
        if (!snap?.booking_id || known.has(snap.booking_id)) continue;
        const group = groups.get(snap.booking_id) ?? {
            bookingId: snap.booking_id, userId: snap.user_id ?? null, name: '', paid: 0,
            first: null, last: null, invoices: [], charged: [], seen: new Set<string>(),
        };
        groups.set(snap.booking_id, group);
        // O mesmo pagamento conta uma vez, mesmo que tenha dois documentos.
        if (group.seen.has(doc.source_id)) continue;
        group.seen.add(doc.source_id);
        group.name ||= (doc.customer || snap.billing_name || '').trim();
        // O valor base, sem a taxa do cartão: é o que entra nas contas da viagem.
        group.paid = Math.round((group.paid + Number(snap.amount || 0)) * 100) / 100;
        group.charged.push(Number(doc.amount || snap.amount || 0));
        const on = doc.payment_confirmed_at?.slice(0, 10) ?? null;
        if (on && (!group.first || on < group.first)) group.first = on;
        if (on && (!group.last || on > group.last)) group.last = on;
        if (doc.factpt_number) group.invoices.push(doc.factpt_number);
    }
    return [...groups.values()]
        .filter((group) => group.paid > 0)
        .map(({ bookingId, userId, name, paid, first, last, invoices, charged }) => ({
            bookingId, userId, name: name || 'Sem nome', paid, first, last, invoices, charged,
        }))
        .sort((a, b) => (b.last || '').localeCompare(a.last || ''));
}

export type BookingTrace = { source_table: string; source_id: string; source_label: string | null; metadata: { booking_id?: string; paid_amount?: number | string } | null };

/**
 * A lista de contactos do marketing guarda uma cópia de cada reserva e pessoa,
 * que fica mesmo depois de a reserva ser apagada: é ela que diz a viagem.
 */
export function tracesOf(rows: BookingTrace[]) {
    const traces = new Map<string, { title: string | null; people: Set<string>; paid: number }>();
    for (const row of rows) {
        const id = row.source_table === 'bookings' ? row.source_id : row.metadata?.booking_id;
        if (!id) continue;
        const trace = traces.get(id) ?? { title: null, people: new Set<string>(), paid: 0 };
        trace.title ||= row.source_label?.trim() || null;
        if (row.source_table === 'pilgrims') trace.people.add(row.source_id);
        else trace.paid = Math.max(trace.paid, Number(row.metadata?.paid_amount || 0));
        traces.set(id, trace);
    }
    return traces;
}
