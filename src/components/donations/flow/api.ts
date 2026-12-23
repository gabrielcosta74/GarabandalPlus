import { captureAnalyticsEvent } from '../../../lib/analytics';
import type { AppDonationAttribution } from '../../../lib/app-donation-attribution';
import { MONTHLY_CONSENT_VERSION } from '../../../lib/donation-monthly';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { REDUNIQ_SOLUTIONS } from '../../../lib/payment-options';
import type { MethodId } from './copy';
import type { Details } from './types';

type Donation = {
    amount: number;
    details: Details;
    locale: 'pt' | 'en';
    appAttribution: AppDonationAttribution | null;
};

const ALLOWED_PROOFS = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
const MAX_PROOF_BYTES = 10 * 1024 * 1024;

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

export async function registerTransfer(donation: Donation, proofUrl: string): Promise<void> {
    track('donation_payment_submitted', donation, 'bank_transfer');
    try {
        await post('/api/donations/manual', { ...donorBody(donation), proofUrl });
        track('donation_manual_registered', donation, 'bank_transfer');
    } catch (error) {
        track('donation_payment_failed', donation, 'bank_transfer');
        throw error;
    }
}

export type ProofProblem = 'type' | 'size' | 'failed';

export class ProofError extends Error {
    constructor(readonly problem: ProofProblem) {
        super(problem);
    }
}

export async function uploadProof(file: File): Promise<string> {
    if (!ALLOWED_PROOFS.includes(file.type)) throw new ProofError('type');
    if (file.size > MAX_PROOF_BYTES) throw new ProofError('size');

    const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${file.name.split('.').pop() || 'file'}`;
    const bucket = supabaseBrowser.storage.from('payment-proofs');
    const { error } = await Promise.race([
        bucket.upload(fileName, file, { cacheControl: '3600', upsert: true, contentType: file.type }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new ProofError('failed')), 45_000)),
    ]);
    if (error) throw new ProofError('failed');
    return bucket.getPublicUrl(fileName).data.publicUrl;
}
