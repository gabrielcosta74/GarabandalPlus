/**
 * Core Membership Logic (Pure Functions)
 * Extracted for testing purposes.
 */

// 1. Calculate Next Quota Date
// Rule: the fee runs until Jan 31 of the year after the payment. Renewals open on Dec 1,
// so a December payment already pays for the following year (Dec 2026 -> Jan 31, 2028).
// It depends only on the payment date, never on the current due date: the webhook, the
// thank-you page and the reconciliation can all process the same payment.
export const calculateNextQuotaDate = (paymentDate: Date = new Date()) => {
    const paidInDecember = paymentDate.getUTCMonth() === 11;
    const feeYear = paymentDate.getUTCFullYear() + (paidInDecember ? 1 : 0);
    return new Date(Date.UTC(feeYear + 1, 0, 31));
};

// First payments confirmed online before this day were sold as valid until Jan 31, 2027.
const DECEMBER_RULE_START = Date.UTC(2026, 11, 14);

// 1b. Due date after an online payment is confirmed. The same payment can be confirmed again
// months later (an old thank-you page reopened): it must neither extend nor shorten the fee.
export const resolveQuotaDateAfterPayment = ({
    gatewayDate,
    alreadyPaid,
    recordedDate,
    currentDueDate,
    now = new Date(),
}: {
    gatewayDate?: Date | null;
    /** The payment row was already marked as paid before this confirmation. */
    alreadyPaid: boolean;
    recordedDate?: string | null;
    currentDueDate?: string | null;
    now?: Date;
}) => {
    const recorded = alreadyPaid && recordedDate ? new Date(recordedDate) : null;
    const paymentDate = gatewayDate
        ?? (recorded && !Number.isNaN(recorded.getTime()) ? recorded : now);
    const confirmedUnderOldRule = alreadyPaid && paymentDate.getTime() < DECEMBER_RULE_START;
    const next = confirmedUnderOldRule
        ? new Date(Date.UTC(paymentDate.getUTCFullYear() + 1, 0, 31))
        : calculateNextQuotaDate(paymentDate);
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
