import { SupabaseClient } from '@supabase/supabase-js';
import { reduniqClient } from './reduniq/client';
import { findTransaction } from './reduniq/find-transaction';
import { acceptableSettlement, gatewayAmountCents as amountCentsFromGateway, gatewayOrderRef as orderRefFromGateway, storeChargeCents } from './reduniq/settlement';
import {
    handleDonationSuccess,
    handleMembershipSuccess,
    handlePilgrimageSuccess,
    handleStoreSuccess,
    PaymentHandlerContext,
} from './payment-handlers';

export type ReconcileKind = 'quota' | 'donation' | 'pilgrimage' | 'store';
export type ReconcileClassification = 'CONFIRMED_PAID' | 'PENDING_AT_GATEWAY' | 'FAILED' | 'UNKNOWN' | 'REDUNIQ_ERROR';

export type ReconcileRow = {
    kind: ReconcileKind;
    id: string;
    user_id?: string | null;
    order_ref: string;
    token: string | null;
    /** Principal credited to the underlying donation, booking, quota or order. */
    amount: number;
    /** Gross amount expected at Reduniq, including any processing fee. */
    gatewayAmount?: number;
    email?: string | null;
    name?: string | null;
    metadata?: any;
    raw: any;
};

export type ReconcileResult = {
    row: ReconcileRow;
    classification: ReconcileClassification;
    gatewayStatus: string | null;
    gatewayTxId: string | null;
    /** `payment.solution`, only from the token's own result. */
    gatewaySolution?: string | null;
    gatewayDate: string | null;
    gatewayAmountCents?: number | null;
    gatewayOrderRef?: string | null;
    applied: boolean;
    markedFailed?: boolean;
    error?: string;
    errorDisposition?: 'retry' | 'review';
};

export type ReconcileOptions = {
    // Optional administrative lookback. The cron leaves this unset so a
    // confirmed payment can never age out of reconciliation.
    windowDays?: number;
    minAgeMinutes?: number;       // ignore rows newer than this (default 30) to let in-flight settle
    kinds?: ReconcileKind[];
    apply?: boolean;              // run handlers on CONFIRMED_PAID
    markFailed?: boolean;         // mark FAILED rows as failed in DB
    onlyRef?: string;
};

export async function loadPendingRows(
    supabase: SupabaseClient,
    opts: ReconcileOptions,
): Promise<ReconcileRow[]> {
    const windowDays = opts.windowDays;
    if (
        windowDays !== undefined
        && (!Number.isFinite(windowDays) || windowDays <= 0)
    ) {
        throw new Error('windowDays must be a positive number when provided.');
    }
    const kinds = opts.kinds ?? (['quota', 'donation', 'pilgrimage', 'store'] as ReconcileKind[]);
    const cutoffIso = windowDays === undefined
        ? null
        : new Date(Date.now() - windowDays * 86400 * 1000).toISOString();
    const minAgeIso = new Date(Date.now() - (opts.minAgeMinutes ?? 30) * 60 * 1000).toISOString();
    const rows: ReconcileRow[] = [];

    if (kinds.includes('quota')) {
        let query = supabase
            .from('pagamentos_quotas')
            .select('id, user_id, valor, estado, payment_intent_id, external_reference, data_pagamento, notes')
            .in('estado', ['pendente', 'pending'])
            .like('metodo_pagamento', 'reduniq%');
        if (cutoffIso) {
            query = query.gte('data_pagamento', cutoffIso.slice(0, 10));
        }
        const { data, error } = await query;
        if (error) {
            throw new Error(`Falha ao carregar quotas pendentes: ${error.message}`);
        }
        for (const r of data || []) {
            rows.push({ kind: 'quota', id: String(r.id), user_id: r.user_id, order_ref: r.external_reference, token: r.payment_intent_id, amount: Number(r.valor), raw: r });
        }
    }

    if (kinds.includes('donation')) {
        let query = supabase
            .from('donations')
            .select('id, user_id, amount_cents, currency, status, method, payment_intent_id, external_reference, donor_email, donor_name, metadata, created_at')
            .eq('status', 'pending')
            .lte('created_at', minAgeIso);
        if (cutoffIso) {
            query = query.gte('created_at', cutoffIso);
        }
        const { data, error } = await query;
        if (error) {
            throw new Error(`Falha ao carregar donativos pendentes: ${error.message}`);
        }
        for (const r of data || []) {
            if ((r.metadata as any)?.provider !== 'reduniq') continue;
            rows.push({ kind: 'donation', id: String(r.id), user_id: r.user_id, order_ref: r.external_reference, token: r.payment_intent_id, amount: Number(r.amount_cents) / 100, email: r.donor_email, name: r.donor_name, metadata: r.metadata, raw: r });
        }
    }

    if (kinds.includes('pilgrimage')) {
        let query = supabase
            .from('pilgrimage_payments')
            .select('id, booking_id, user_id, amount, charged_amount, status, method, payment_intent_id, external_reference, notes, created_at')
            .in('status', ['pending', 'pending_payment'])
            .like('method', 'reduniq%')
            .lte('created_at', minAgeIso);
        if (cutoffIso) {
            query = query.gte('created_at', cutoffIso);
        }
        const { data, error } = await query;
        if (error) {
            throw new Error(`Falha ao carregar pagamentos de peregrinação pendentes: ${error.message}`);
        }
        for (const r of data || []) {
            rows.push({
                kind: 'pilgrimage',
                id: String(r.id),
                user_id: r.user_id,
                order_ref: r.external_reference,
                token: r.payment_intent_id,
                amount: Number(r.amount),
                gatewayAmount: Number(r.charged_amount || r.amount),
                raw: r,
            });
        }
    }

    if (kinds.includes('store')) {
        let query = supabase
            .from('store_orders')
            .select('id, order_ref, buyer_email, buyer_name, total_amount, store_credits_used, status, payment_provider, payment_reference, currency, created_at, buyer_user_id')
            .eq('status', 'pending')
            .eq('payment_provider', 'reduniq')
            .lte('created_at', minAgeIso);
        if (cutoffIso) {
            query = query.gte('created_at', cutoffIso);
        }
        const { data, error } = await query;
        if (error) {
            throw new Error(`Falha ao carregar encomendas pendentes: ${error.message}`);
        }
        for (const r of data || []) {
            rows.push({ kind: 'store', id: String(r.id), user_id: r.buyer_user_id, order_ref: r.order_ref, token: r.payment_reference, amount: Number(r.total_amount), gatewayAmount: storeChargeCents(r) / 100, email: r.buyer_email, name: r.buyer_name, raw: r });
        }
    }

    if (opts.onlyRef) return rows.filter((r) => r.order_ref === opts.onlyRef);
    return rows;
}

function parseGatewayDate(raw: any): Date | undefined {
    if (!raw) return undefined;
    const s = String(raw).trim().replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00');
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? undefined : d;
}

export function reconciledPrincipalAmountCents(row: ReconcileRow): number {
    return Math.round(row.amount * 100);
}

export function reconciledGatewayAmountCents(row: ReconcileRow): number {
    return Math.round((row.gatewayAmount ?? row.amount) * 100);
}

export async function classifyRow(row: ReconcileRow): Promise<ReconcileResult> {
    try {
        let raw: unknown = null;
        let gatewayStatus: string | null = null;
        let gatewayTxId: string | null = null;
        let gatewaySolution: string | null = null;
        let gatewayDate: string | null = null;
        let gatewayAmountCents: number | null = null;
        let gatewayOrderRef: string | null = null;
        let reduniqError: string | null = null;
        let errorDisposition: 'retry' | 'review' | undefined;

        if (row.token) {
            const gs = await reduniqClient.getOrderStatus(row.token);
            if (gs.success) {
                gatewayStatus = gs.status === 'success' ? '4' : gs.status === 'failed' ? '3' : gs.status === 'pending' ? '2' : null;
                gatewayTxId = gs.transactionId || null;
                gatewaySolution = (gs.raw as any)?.payment?.solution ? String((gs.raw as any).payment.solution) : null;
                gatewayDate = (gs.raw as any)?.transaction?.date || null;
                raw = gs.raw;
                gatewayAmountCents = amountCentsFromGateway(gs.raw);
                gatewayOrderRef = orderRefFromGateway(gs.raw);
            } else {
                reduniqError = gs.error || 'getOrderStatus failed';
                errorDisposition = gs.resultCode === '00100007'
                    || /invalid token/i.test(reduniqError)
                    ? 'review'
                    : 'retry';
            }
        }

        const hasTerminalTokenStatus = gatewayStatus === '4' || gatewayStatus === '3';
        if (!hasTerminalTokenStatus) {
            const search = await findTransaction(row.order_ref);

            if (search.ok) {
                const best = search.found;
                if (best && (!gatewayStatus || best.status === '4' || best.status === '3')) {
                    raw = best.raw;
                    gatewayStatus = best.status;
                    gatewayTxId = best.transactionId;
                    gatewaySolution = null;
                    gatewayDate = best.date;
                    gatewayAmountCents = amountCentsFromGateway(best.raw);
                    gatewayOrderRef = best.orderRef;
                }
            } else {
                reduniqError = search.error;
                // A failed fallback search is an operational failure even when
                // getResult previously reported a permanently invalid token.
                errorDisposition = 'retry';
            }
        }

        let classification: ReconcileClassification = 'UNKNOWN';
        if (gatewayStatus === '4') classification = 'CONFIRMED_PAID';
        else if (gatewayStatus === '3') classification = 'FAILED';
        else if (['0', '1', '2'].includes(gatewayStatus || '')) classification = 'PENDING_AT_GATEWAY';
        else if (reduniqError) classification = 'REDUNIQ_ERROR';

        if (
            (classification === 'CONFIRMED_PAID' || classification === 'FAILED')
            && gatewayOrderRef
            && gatewayOrderRef !== row.order_ref
        ) {
            classification = 'REDUNIQ_ERROR';
            reduniqError = `Referência Reduniq divergente: ${gatewayOrderRef}.`;
            errorDisposition = 'review';
        }
        const expectedAmountCents = reconciledGatewayAmountCents(row);
        if (
            classification === 'CONFIRMED_PAID'
            && gatewayAmountCents !== expectedAmountCents
        ) {
            classification = 'REDUNIQ_ERROR';
            reduniqError =
                `Montante Reduniq divergente: ${gatewayAmountCents ?? 'sem valor'} cêntimos; `
                + `esperado ${expectedAmountCents}.`;
            errorDisposition = 'review';
        }

        if (classification === 'CONFIRMED_PAID' && (!gatewayTxId || !acceptableSettlement(raw))) {
            classification = 'REDUNIQ_ERROR';
            reduniqError = 'Confirmação Reduniq incompleta, noutra moeda ou marcada como fraude.';
            errorDisposition = 'review';
        }

        return {
            row,
            classification,
            gatewayStatus,
            gatewayTxId,
            gatewaySolution,
            gatewayDate,
            gatewayAmountCents,
            gatewayOrderRef,
            applied: false,
            error: classification === 'REDUNIQ_ERROR'
                ? reduniqError || 'Falha desconhecida ao consultar a Reduniq.'
                : undefined,
            errorDisposition: classification === 'REDUNIQ_ERROR'
                ? errorDisposition || 'retry'
                : undefined,
        };
    } catch (e: any) {
        return {
            row,
            classification: 'REDUNIQ_ERROR',
            gatewayStatus: null,
            gatewayTxId: null,
            gatewayDate: null,
            applied: false,
            error: e.message,
            errorDisposition: 'retry',
        };
    }
}

export async function requireManualFactPtApproval(
    supabase: SupabaseClient,
    row: ReconcileRow,
): Promise<void> {
    const table = row.kind === 'donation'
        ? 'donations'
        : row.kind === 'quota'
            ? 'pagamentos_quotas'
            : row.kind === 'pilgrimage'
                ? 'pilgrimage_payments'
                : 'store_orders';
    const { data, error } = await supabase
        .from(table)
        .update({ factpt_review_required: true })
        .eq('id', row.id)
        .select('id')
        .maybeSingle();
    if (error) {
        throw new Error(
            `Falha ao colocar ${row.kind} em revisão fiscal manual: ${error.message}`,
        );
    }
    if (!data) {
        throw new Error(
            `Não foi possível colocar ${row.kind} em revisão fiscal manual: pagamento não encontrado.`,
        );
    }
}

export async function canAutoIssueReconciledFactPt(
    supabase: SupabaseClient,
    row: ReconcileRow,
): Promise<boolean> {
    // Quotas and the store have their own switch: they go out in other series.
    const setting = row.kind === 'quota' ? 'auto_issue_reconciled_quotas'
        : row.kind === 'store' ? 'auto_issue_reconciled_store'
            : ['donation', 'pilgrimage'].includes(row.kind) ? 'auto_issue_reconciled_reduniq' : null;
    if (!setting) return false;

    const { data, error } = await supabase
        .from('factpt_settings')
        .select(setting)
        .eq('environment', 'production')
        .maybeSingle();
    if (error) {
        throw new Error(
            `Falha ao carregar a configuração fiscal da reconciliação: ${error.message}`,
        );
    }
    return (data as Record<string, unknown> | null)?.[setting] === true;
}

export async function applyConfirmed(supabase: SupabaseClient, res: ReconcileResult): Promise<void> {
    if (res.classification !== 'CONFIRMED_PAID') return;
    const row = res.row;
    // Existing explicit review blocks are never cleared here. When automatic
    // reconciled issuance is disabled (or the source is outside this rollout),
    // persist the block before the paid transition so the FACT.pt trigger
    // creates an awaiting_approval job.
    if (!await canAutoIssueReconciledFactPt(supabase, row)) {
        await requireManualFactPtApproval(supabase, row);
    }
    const amountCents = reconciledPrincipalAmountCents(row);
    const base: PaymentHandlerContext = {
        supabaseServer: supabase,
        amountCents,
        currency: 'EUR',
        paymentReference: row.token || res.gatewayTxId || row.order_ref,
        externalReference: row.order_ref,
        method: 'reduniq',
        metadata: {},
        paymentDate: parseGatewayDate(res.gatewayDate),
    };

    if (row.kind === 'donation') {
        const md: any = row.metadata || {};
        await handleDonationSuccess({
            ...base,
            metadata: {
                type: 'donation',
                userId: row.user_id,
                donorName: md.donorName || row.name,
                donorEmail: md.donorEmail || row.email,
                donorNif: md.donorNif || null,
                donorAddress: md.donorAddress || null,
                donorCity: md.donorCity || null,
                donorZip: md.donorZip || null,
                donorCountry: md.donorCountry || null,
                receiptRequired: md.receiptRequired ?? false,
                taxIdRequested: md.taxIdRequested ?? md.receiptRequired ?? false,
                locale: md.locale || 'pt',
                reduniq_method: md.reduniq_method || null,
                reduniqTransactionId: res.gatewayTxId,
            },
            customerDetails: { name: row.name || null, email: row.email || null },
        });
    } else if (row.kind === 'quota') {
        await handleMembershipSuccess({
            ...base,
            metadata: {
                type: 'membership',
                userId: row.user_id,
                reduniqTransactionId: res.gatewayTxId,
                locale: /\[locale:en\]/i.test(String(row.raw?.notes || '')) ? 'en' : 'pt',
            },
        });
    } else if (row.kind === 'pilgrimage') {
        await handlePilgrimageSuccess({
            ...base,
            metadata: {
                type: 'pilgrimage_payment',
                booking_id: row.raw?.booking_id,
                userId: row.user_id,
                reduniqTransactionId: res.gatewayTxId,
                reduniqSolution: res.gatewaySolution,
                existingNotes: row.raw?.notes || null,
            },
        });
    } else if (row.kind === 'store') {
        await handleStoreSuccess({
            ...base,
            metadata: { type: 'store', orderRef: row.order_ref, reduniqTransactionId: res.gatewayTxId, reduniqSolution: res.gatewaySolution },
            customerDetails: { name: row.name || null, email: row.email || null },
        });
    }
    res.applied = true;
}

export async function markFailed(supabase: SupabaseClient, res: ReconcileResult): Promise<void> {
    if (res.classification !== 'FAILED') return;
    const { kind, id } = res.row;
    // Paid in the meantime: leave it alone.
    const result = kind === 'donation'
        ? await supabase.from('donations').update({ status: 'failed' }).eq('id', id).eq('status', 'pending')
        : kind === 'quota'
            ? await supabase.from('pagamentos_quotas').update({ estado: 'failed' }).eq('id', id).in('estado', ['pendente', 'pending'])
            : kind === 'pilgrimage'
                ? await supabase.from('pilgrimage_payments').update({ status: 'failed' }).eq('id', id).in('status', ['pending', 'pending_payment'])
                : await supabase.from('store_orders').update({ status: 'failed' }).eq('id', id).eq('status', 'pending');
    if (result.error) {
        throw new Error(`Falha ao marcar ${kind} como falhado: ${result.error.message}`);
    }
    res.markedFailed = true;
}

export async function runReconcile(
    supabase: SupabaseClient,
    opts: ReconcileOptions,
): Promise<{ results: ReconcileResult[]; summary: Record<string, number> }> {
    const rows = await loadPendingRows(supabase, opts);
    const results: ReconcileResult[] = [];
    for (const row of rows) {
        const res = await classifyRow(row);
        try {
            if (opts.apply && res.classification === 'CONFIRMED_PAID') await applyConfirmed(supabase, res);
            else if (opts.markFailed && res.classification === 'FAILED') await markFailed(supabase, res);
        } catch (e: any) {
            res.error = e.message;
        }
        results.push(res);
        await new Promise((r) => setTimeout(r, 100));
    }
    const summary: Record<string, number> = {};
    for (const r of results) summary[r.classification] = (summary[r.classification] || 0) + 1;
    summary.applied = results.filter((r) => r.applied).length;
    summary.markedFailed = results.filter((r) => r.markedFailed).length;
    summary.errors = results.filter((r) => Boolean(r.error)).length;
    return { results, summary };
}
