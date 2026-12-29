import { reduniqClient } from './client';
import { gatewayOrderRef } from './settlement';

type Found = { status: string; token: string; transactionId: string | null; orderRef: string; date: string | null; raw: any };

const statusOf = (raw: any) => String(raw?.transaction?.status ?? '');
const dateOf = (raw: any) => String(raw?.transaction?.date ?? '');

/**
 * Reduniq's own view of an order, for when the token saved at checkout does not answer.
 * Search results leave out the order reference, so each one is read back by its token
 * and only counts once Reduniq names this order.
 */
export async function findTransaction(orderRef: string): Promise<{ ok: true; found: Found | null } | { ok: false; error: string }> {
    const search = await reduniqClient.searchTransactions({ orderRef, limit: 25 });
    if (!search.ok) return { ok: false, error: search.error || `searchTransactions failed (${search.status})` };

    // A paid attempt settles the order even if a later one was declined.
    const attempts = (Array.isArray(search.data?.transactions) ? search.data.transactions : [])
        .filter((item: any) => item?.token)
        .sort((a: any, b: any) => statusOf(b).localeCompare(statusOf(a)) || dateOf(b).localeCompare(dateOf(a)));

    for (const attempt of attempts.slice(0, 5)) {
        const token = String(attempt.token);
        const result = await reduniqClient.getResult(token);
        if (!result.ok) return { ok: false, error: result.error || `getResult failed (${result.status})` };
        const raw = result.data;
        if (gatewayOrderRef(raw) !== orderRef || !statusOf(raw)) continue;
        const id = raw?.transaction?.id;
        return { ok: true, found: { status: statusOf(raw), token, transactionId: id ? String(id) : null, orderRef, date: dateOf(raw) || null, raw } };
    }
    return { ok: true, found: null };
}

const listed = (search: Awaited<ReturnType<typeof reduniqClient.searchTransactions>>) =>
    search.ok && search.data?.result?.code === '00000000' && Array.isArray(search.data.transactions) ? search.data.transactions as Array<{ token?: unknown }> : null;

/**
 * The paid transaction of a charge made with a saved card. `null`: none; `undefined`: could not tell.
 * getResult only repeats the reference we sent as private data, and scheduled charges cannot send any.
 * The search matches references exactly, so its answer counts unless the transaction names another order.
 */
export async function findPaid(orderRef: string) {
    const transactions = listed(await reduniqClient.searchTransactions({ orderRef, status: 4, limit: 10 }));
    if (!transactions) return undefined;
    for (const item of transactions) {
        if (statusOf(item) !== '4' || typeof item.token !== 'string') continue;
        const proof = await reduniqClient.getOrderStatus(item.token);
        if (proof.success && proof.status === 'success' && (proof.orderRef ?? orderRef) === orderRef) {
            return { proof: { ...proof, orderRef }, token: item.token };
        }
    }
    return transactions.length ? undefined : null;
}

/** Did Reduniq try to charge this order and get refused? */
export async function wasRefused(orderRef: string) {
    return Boolean(listed(await reduniqClient.searchTransactions({ orderRef, status: 3, limit: 1 }))?.length);
}
