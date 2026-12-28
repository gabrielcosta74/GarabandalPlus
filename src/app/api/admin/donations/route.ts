import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';
import { verifyAdmin } from '../../../../lib/admin-auth';
import { PROOFS_BUCKET } from '../../../../lib/payment-proofs';
import { signReceipts } from '../../../../lib/receipt-utils';

export const dynamic = 'force-dynamic';

/** A Reduniq fica gravada como cartão ou PIX; o método verdadeiro está em `metadata.reduniq_method`. */
const PAID_WITH: Record<string, string> = {
    bank_transfer: 'method.eq.bank_transfer',
    stripe_card: 'and(method.eq.stripe_card,or(metadata->>reduniq_method.is.null,metadata->>reduniq_method.ilike.*card*))',
    stripe_apple_pay: 'method.eq.stripe_apple_pay,metadata->>reduniq_method.ilike.*apple*',
    pix: 'method.eq.pix,metadata->>reduniq_method.ilike.*pix*',
    mbway: 'metadata->>reduniq_method.ilike.*mbway*',
    multibanco: 'metadata->>reduniq_method.ilike.*multibanco*',
};

export async function GET(req: Request) {
    const { authorized, error: authError } = await verifyAdmin(req);
    if (!authorized) {
        const status = authError === 'Forbidden: Not an Admin' ? 403 : 401;
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status });
    }

    if (!supabaseServer) {
        return NextResponse.json({ error: 'Database Config Error' }, { status: 500 });
    }

    try {
        const url = new URL(req.url);
        const status = url.searchParams.get('status');
        const receiptStatus = url.searchParams.get('receipt_status');
        const method = url.searchParams.get('method');
        const kind = url.searchParams.get('kind');
        const onlyWithProof = url.searchParams.get('with_proof') === 'true';
        const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '200', 10) || 200, 1), 500);
        const offset = Math.max(parseInt(url.searchParams.get('offset') || '0', 10) || 0, 0);

        let query = supabaseServer
            .from('donations')
            .select('*')
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1);

        if (status && status !== 'all') {
            query = query.eq('status', status);
        }
        if (receiptStatus && receiptStatus !== 'all') {
            query = query.eq('receipt_status', receiptStatus);
        }
        if (method && method !== 'all') {
            const paidWith = PAID_WITH[method];
            if (!paidWith) return NextResponse.json({ error: 'Método inválido.' }, { status: 400 });
            query = query.or(paidWith);
        }
        if (kind === 'monthly') query = query.not('metadata->>donation_subscription_id', 'is', null);
        if (kind === 'once') query = query.is('metadata->>donation_subscription_id', null);
        if (onlyWithProof) {
            query = query.not('proof_url', 'is', null);
        }

        const { data: donations, error } = await query;

        if (error) throw error;

        const rows = donations || [];
        const proofs = await signReceipts(rows.map(row => row.proof_url), PROOFS_BUCKET);
        return NextResponse.json(rows.map(row => ({
            ...row,
            has_proof: Boolean(row.proof_url),
            proof_url: proofs.get(row.proof_url) ?? null,
        })));

    } catch (error) {
        console.error("Admin Donations API Error:", error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
