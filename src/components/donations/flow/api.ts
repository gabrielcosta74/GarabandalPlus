import { captureAnalyticsEvent } from '../../../lib/analytics';
import type { AppDonationAttribution } from '../../../lib/app-donation-attribution';
import { MONTHLY_CONSENT_VERSION } from '../../../lib/donation-monthly';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { REDUNIQ_SOLUTIONS } from '../../../lib/payment-options';
import { proofProblem, type ProofProblem } from '../../../lib/proof-file';
import type { MethodId } from './copy';
import type { Details } from './types';

type Donation = {
    amount: number;
    details: Details;
    locale: 'pt' | 'en';
    appAttribution: AppDonationAttribution | null;
};

const requestHeaders = async () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const { data: { session } } = await supabaseBrowser.auth.getSession();
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
    return headers;
};

const donorBody = ({ amount, details, appAttribution }: Donation) => ({
    amount,
    donorName: details.name,
    donorEmail: details.email,
    donorAddress: details.address,
    donorCity: details.city,
    donorZip: details.postalCode,
    donorCountry: details.country || undefined,
    donorNif: details.taxIdRequested ? details.nif.replace(/\D/g, '') : null,
    receiptRequired: details.taxIdRequested,
    ...(appAttribution ? { appAttribution } : {}),
});

async function post(url: string, body: unknown): Promise<{ url?: string }> {
    const res = await fetch(url, { method: 'POST', headers: await requestHeaders(), body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({})) as { message?: string; url?: string };
    if (!res.ok) throw new Error(data.message || '');
    return data;
}

const track = (event: string, donation: Donation, provider: string, method?: string) =>
    captureAnalyticsEvent(event, {
        amount: donation.amount,
        payment_provider: provider,
        ...(method ? { payment_method: method } : {}),
        receipt_requested: donation.details.taxIdRequested,
        locale: donation.locale,
    });

/** Donativo único online. Devolve a página da Reduniq já no método escolhido. */
export async function startCheckout(donation: Donation, method: MethodId): Promise<string> {
    track('donation_payment_submitted', donation, 'reduniq', method);
    try {
        const { url } = await post('/api/checkout', {
            ...donorBody(donation),
            type: 'donation',
            locale: donation.locale,
            provider: 'reduniq',
            paymentOptionId: method,
            reduniqSolution: REDUNIQ_SOLUTIONS[method],
        });
        if (!url) throw new Error('');
        track('donation_payment_started', donation, 'reduniq', method);
        return url;
    } catch (error) {
        track('donation_payment_failed', donation, 'reduniq', method);
        throw error;
    }
}

/** Donativo mensal: paga o primeiro mês na Reduniq, que guarda o cartão para os seguintes. */
export async function startMonthlyDonation(donation: Donation): Promise<string> {
    track('donation_monthly_submitted', donation, 'reduniq', 'reduniq_card');
    try {
        const { url } = await post('/api/donations/monthly', {
            ...donorBody(donation),
            locale: donation.locale,
            consentVersion: MONTHLY_CONSENT_VERSION,
        });
        if (!url) throw new Error('');
        track('donation_monthly_started', donation, 'reduniq', 'reduniq_card');
        return url;
    } catch (error) {
        track('donation_payment_failed', donation, 'reduniq', 'reduniq_card');
        throw error;
    }
}

export async function registerTransfer(donation: Donation, proofPath: string): Promise<void> {
    track('donation_payment_submitted', donation, 'bank_transfer');
    try {
        await post('/api/donations/manual', { ...donorBody(donation), proofUrl: proofPath });
        track('donation_manual_registered', donation, 'bank_transfer');
    } catch (error) {
        track('donation_payment_failed', donation, 'bank_transfer');
        throw error;
    }
}

export class ProofError extends Error {
    constructor(readonly problem: ProofProblem) {
        super(problem);
    }
}

/** Sends the file to our server, which keeps it, and returns its path. No account needed. */
export async function uploadProof(file: File): Promise<string> {
    const problem = proofProblem(file);
    if (problem) throw new ProofError(problem);

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 120_000);
    try {
        const res = await fetch('/api/donations/proof', {
            method: 'POST',
            headers: { 'Content-Type': file.type || 'application/octet-stream' },
            body: file,
            signal: abort.signal,
        });
        const { path } = await res.json().catch(() => ({})) as { path?: string };
        if (res.ok && path) return path;
        throw new ProofError(res.status === 413 ? 'size' : res.status === 415 ? 'type' : 'failed');
    } catch (error) {
        throw error instanceof ProofError ? error : new ProofError('failed');
    } finally {
        clearTimeout(timer);
    }
}
