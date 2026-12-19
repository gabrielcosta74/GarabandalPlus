/**
 * Core Membership Logic (Pure Functions)
 * Extracted for testing purposes.
 */

import { isPaidStatus } from './membership-status';

// 1. Calculate Next Quota Date
// Rule: the fee runs until Jan 31 of the year after the payment. Renewals open on Dec 1:
// a December payment counts for the following year (Dec 2026 -> Jan 31, 2028) only when the
// current fee was already paid. Anyone joining or returning in December pays the fee that is
// running, and renews in January like everyone else.
export const calculateNextQuotaDate = (paymentDate: Date = new Date(), isRenewal = false) => {
    const paysNextYear = isRenewal && paymentDate.getUTCMonth() === 11;
    const feeYear = paymentDate.getUTCFullYear() + (paysNextYear ? 1 : 0);
    return new Date(Date.UTC(feeYear + 1, 0, 31));
};

// 1a. Whether the fee running on that day is already paid, so a new payment is a renewal.
export const hasPaidCurrentFee = (
    member: { is_membro?: boolean | null; estado_quota?: string | null; proxima_quota?: string | null } | null | undefined,
    onDate: Date = new Date(),
) => {
    if (!member?.is_membro || !isPaidStatus(member.estado_quota) || !member.proxima_quota) return false;
    return new Date(member.proxima_quota).getTime() >= calculateNextQuotaDate(onDate).getTime();
};

// Decided when the payment page opens and kept in the payment notes: the webhook, the
// thank-you page and the reconciliation can all confirm the same payment, in any order,
// and by then the member row may already have changed.
export const RENEWAL_NOTE = '[renewal]';
export const isRenewalNote = (notes?: string | null) => String(notes ?? '').includes(RENEWAL_NOTE);

// 1b. Due date after an online payment is confirmed. The same payment can be confirmed again
// months later (an old thank-you page reopened): it must neither extend nor shorten the fee.
export const resolveQuotaDateAfterPayment = ({
    gatewayDate,
    isRenewal,
    alreadyPaid,
    recordedDate,
    currentDueDate,
    now = new Date(),
}: {
    gatewayDate?: Date | null;
    isRenewal: boolean;
    /** The payment row was already marked as paid before this confirmation. */
    alreadyPaid: boolean;
    recordedDate?: string | null;
    currentDueDate?: string | null;
    now?: Date;
}) => {
    const recorded = alreadyPaid && recordedDate ? new Date(recordedDate) : null;
    const paymentDate = gatewayDate
        ?? (recorded && !Number.isNaN(recorded.getTime()) ? recorded : now);
    const next = calculateNextQuotaDate(paymentDate, isRenewal);
    const current = currentDueDate ? new Date(currentDueDate) : null;
    return current && current.getTime() > next.getTime() ? current : next;
};

// 2. Calculate Expiration Date (1 day after quota date?)
export const calculateExpirationDate = (quotaDate: Date) => {
    const expiration = new Date(quotaDate);
    expiration.setDate(quotaDate.getDate() + 1);
    return expiration;
};

// 3. Days Between (UTC)
const DAY_MS = 24 * 60 * 60 * 1000;
export const daysBetweenUtc = (from: Date, to: Date) => {
    // Normalize to midnight UTC
    const utcFrom = new Date(Date.UTC(from.getFullYear(), from.getMonth(), from.getDate()));
    const utcTo = new Date(Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()));
    const diff = utcTo.getTime() - utcFrom.getTime();
    return Math.round(diff / DAY_MS);
};

// 4. Status Determination
export const determineMemberStatus = (
    currentStatus: string | null,
    nextQuotaDate: string | null,
    isPaid: boolean,
    now: Date = new Date()
) => {
    const status = (currentStatus || '').toLowerCase();

    // If explicitly revoked/expired/paid, respect it (unless calculating transitions)
    if (status === 'revogado') return 'revogado';
    if (status === 'expirado') return 'expirado';
    // Wait, the Cron job updates these. We want to test the TRANSITION logic here.

    if (!nextQuotaDate) return status || 'pendente';

    const dueDate = new Date(nextQuotaDate);
    const diff = daysBetweenUtc(now, dueDate);

    // No grace period: any day past due => expired.
    if (isPaid) return 'pago';
    if (diff < 0) return 'expirado';
    return status || 'pendente';
};
