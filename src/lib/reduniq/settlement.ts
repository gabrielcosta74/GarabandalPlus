/** What Reduniq itself answered about a payment. Nothing here comes from the browser or the notification. */
export type Proof = {
    token: string;
    transactionId: string | null;
    orderRef: string | null;
    paid: boolean;
    raw: any;
};

export type PaymentKind = 'store' | 'donation' | 'quota' | 'pilgrimage' | 'auction';

/** Reduniq amounts are integer cents. Null when missing, malformed or contradictory: never rounded. */
export function gatewayAmountCents(raw: any): number | null {
    const values = [raw?.payment?.amount, raw?.transaction?.amount, raw?.order?.amount, raw?.amount]
        .filter((value) => value != null)
        .map((value) => (/^\d+$/.test(String(value)) ? Number(value) : NaN));
    const [first] = values;
    return values.length && Number.isSafeInteger(first) && values.every((value) => value === first) ? first : null;
}

export function gatewayOrderRef(raw: any): string | null {
    const privateData = Array.isArray(raw?.privateData) ? raw.privateData : [];
    const ref = raw?.order?.ref
        || raw?.orderRef
        || raw?.order_ref
        || privateData.find((item: any) => item?.name === 'orderRef' || item?.name === 'order.ref')?.value;
    return ref ? String(ref).trim() || null : null;
}

/** The terminal only takes euros and leaves the currency out of most answers. */
export function acceptableSettlement(raw: any): boolean {
    const currencies = [raw?.payment?.currency, raw?.transaction?.currency, raw?.order?.currency, raw?.currency];
    return currencies.every((value) => value == null || ['EUR', '978'].includes(String(value).trim().toUpperCase()))
        && !['true', '1'].includes(String(raw?.transaction?.isFraud).toLowerCase())
        // 100 only reserves the money on the card: nothing was collected.
        && String(raw?.payment?.action) !== '100';
}

/** Store credits are taken off before the card is charged, but stay in the order total. */
export const storeChargeCents = (row: { total_amount: unknown; store_credits_used?: unknown }) =>
    Math.round(Number(row.total_amount) * 100) - Math.round(Number(row.store_credits_used ?? 0) * 100);

function chargedCents(kind: PaymentKind, row: Record<string, any>): number {
    switch (kind) {
        case 'store': return storeChargeCents(row as { total_amount: unknown });
        case 'donation': return Number(row.amount_cents);
        case 'quota': return Math.round(Number(row.valor) * 100);
        case 'pilgrimage': return Math.round((Number(row.amount) + Number(row.processing_fee_amount ?? 0)) * 100);
        case 'auction': return Number(row.current_bid || row.starting_price);
    }
}

const auctionRef = (row: Record<string, any>) => `auc${String(row.id).slice(0, 8)}`;

/** Why this answer cannot settle this payment, or null when it can. */
export function settlementProblem(kind: PaymentKind, row: Record<string, any>, proof: Proof): 'reference' | 'amount' | 'details' | null {
    const saved = String((kind === 'store' ? row.payment_reference : row.payment_intent_id) ?? '').trim();
    if (proof.orderRef) {
        const ours = kind === 'auction'
            ? proof.orderRef.startsWith(auctionRef(row))
            : proof.orderRef === (kind === 'store' ? row.order_ref : row.external_reference);
        if (!ours) return 'reference';
    } else if (!saved || saved !== proof.token) {
        // Without a reference from Reduniq, only the token saved at checkout ties the two together.
        return 'reference';
    }
    if (!proof.paid) return null;
    if (!proof.transactionId?.trim() || !acceptableSettlement(proof.raw)) return 'details';
    const expected = chargedCents(kind, row);
    return expected > 0 && gatewayAmountCents(proof.raw) === expected ? null : 'amount';
}

/** Already recorded as paid. Bookings from before August 2026 did not keep the card fee, so their charge no longer adds up. */
export const isSettled = (kind: PaymentKind, row: Record<string, any>) =>
    ({ donation: 'succeeded', quota: 'pago', store: 'paid', pilgrimage: 'verified', auction: 'paid' })[kind] === (kind === 'quota' ? row.estado : row.status);
