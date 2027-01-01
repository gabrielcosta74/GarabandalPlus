import { NextResponse } from 'next/server';
import { reduniqClient } from '../../../../lib/reduniq/client';
import { gatewayOrderRef, isSettled, settlementProblem, type PaymentKind } from '../../../../lib/reduniq/settlement';
import { notifyPaymentReview } from '../../../../lib/admin-notifications';
import { supabaseServer } from '../../../../lib/supabase';
import {
    handleDonationSuccess,
    handleMembershipSuccess,
    handlePilgrimageSuccess,
    handleStoreSuccess,
    handleAuctionSuccess,
    handlePaymentFailedOrCanceled,
    PaymentHandlerContext
} from '../../../../lib/payment-handlers';
import { syncBookingAutopay } from '../../../../lib/reduniq/booking-autopay';
import { syncQuotaAutopay } from '../../../../lib/reduniq/quota-autopay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => null);
        const identifier = (value: unknown) =>
            typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

        // Helper function to find token from DB if webhook omitted it
        async function findTokenByOrderRef(orderRef: string) {
            if (!supabaseServer) return null;
            const { data: d } = await supabaseServer.from('donations').select('payment_intent_id').eq('external_reference', orderRef).maybeSingle();
            if (d?.payment_intent_id) return String(d.payment_intent_id);
            const { data: q } = await supabaseServer.from('pagamentos_quotas').select('payment_intent_id').eq('external_reference', orderRef).maybeSingle();
            if (q?.payment_intent_id) return String(q.payment_intent_id);
            const { data: s } = await supabaseServer.from('store_orders').select('payment_reference').eq('order_ref', orderRef).maybeSingle();
            if (s?.payment_reference) return String(s.payment_reference);
            const { data: p } = await supabaseServer.from('pilgrimage_payments').select('payment_intent_id').eq('external_reference', orderRef).maybeSingle();
            if (p?.payment_intent_id) return String(p.payment_intent_id);
            const { data: a } = await supabaseServer.from('auction_items').select('payment_intent_id').eq('payment_intent_id', orderRef).maybeSingle();
            if (a?.payment_intent_id) return String(a.payment_intent_id);
            const auctionPrefix = String(orderRef || '').match(/^auc([0-9a-f]{8})/i)?.[1];
            if (auctionPrefix) {
                const { data: auctionByPrefix } = await supabaseServer
                    .from('auction_items')
                    .select('payment_intent_id')
                    .ilike('id', `${auctionPrefix}%`)
                    .maybeSingle();
                if (auctionByPrefix?.payment_intent_id) return String(auctionByPrefix.payment_intent_id);
            }
            return null;
        }

        // The notification only says which payment to look up. What was paid, and for
        // which order, is always read back from Reduniq.
        const fallbackRef = identifier(body?.order_id || body?.id || body?.reference);
        let token = identifier(body?.token || body?.payment?.token || body?.transaction?.token);
        if (!token && fallbackRef) token = await findTokenByOrderRef(fallbackRef) || fallbackRef;

        if (!token) {
            return NextResponse.json({ message: 'Missing token' }, { status: 400 });
        }

        // Secure Verification: Query Reduniq API for the actual status using token
        const manualCheck = await reduniqClient.getOrderStatus(token);

        if (!manualCheck.success) {
            console.error('[Reduniq Webhook] Verification failed', { resultCode: manualCheck.resultCode });
            return NextResponse.json({ message: 'Verification failed' }, { status: 500 });
        }

        const verifiedStatus = manualCheck.status;
        const paymentSolution = (manualCheck.raw as any)?.payment?.solution ?? null;
        const isSuccess = verifiedStatus === 'success';
        const isFailed = verifiedStatus === 'failed';

        if (!isSuccess && !isFailed) return NextResponse.json({ received: true });

        const referenceToMatch = gatewayOrderRef(manualCheck.raw);
        const transactionId = identifier(manualCheck.transactionId) || null;
        const proof = { token, transactionId, orderRef: referenceToMatch, paid: isSuccess, raw: manualCheck.raw };
        // Answered with 202 so that Reduniq stops retrying: the payment stays pending for a person to look at.
        const needsReview = async (kind: PaymentKind, row: Record<string, any>) => {
            const problem = settlementProblem(kind, row, proof);
            if (!problem) return null;
            if (problem === 'amount' && isSettled(kind, row)) return NextResponse.json({ received: true });
            console.error('[Reduniq Webhook] Payment needs review', { kind, id: row.id, problem });
            if (isSuccess) await notifyPaymentReview(kind, row.id, proof.orderRef);
            return NextResponse.json({ received: true, status: 'review' }, { status: 202 });
        };

        if (!supabaseServer) return NextResponse.json({ message: 'Db unavailable' }, { status: 500 });

        // 1. Try Store Orders
        const { data: storeOrder } = referenceToMatch
            ? await supabaseServer.from('store_orders').select('*').eq('order_ref', referenceToMatch).maybeSingle()
            : await supabaseServer.from('store_orders').select('*').eq('payment_reference', token).maybeSingle();
        if (storeOrder) {
            const review = await needsReview('store', storeOrder);
            if (review) return review;
            if (isSuccess) {
                const context: PaymentHandlerContext = {
                    supabaseServer,
                    amountCents: Math.round((storeOrder.total_amount || 0) * 100),
                    currency: storeOrder.currency || 'EUR',
                    paymentReference: token,
                    externalReference: storeOrder.order_ref,
                    method: 'reduniq',
                    metadata: { type: 'store', orderRef: storeOrder.order_ref, reduniqTransactionId: transactionId, reduniqSolution: paymentSolution },
                    customerDetails: {
                        name: storeOrder.buyer_name,
                        email: storeOrder.buyer_email
                    }
                };
                await handleStoreSuccess(context);
            } else if (isFailed) {
                const context: PaymentHandlerContext = {
                    supabaseServer,
                    amountCents: Math.round((storeOrder.total_amount || 0) * 100),
                    currency: storeOrder.currency || 'EUR',
                    paymentReference: token,
                    externalReference: storeOrder.order_ref,
                    method: 'reduniq',
                    metadata: { type: 'store', orderRef: storeOrder.order_ref, reduniqTransactionId: transactionId, reduniqSolution: paymentSolution },
                    customerDetails: {
                        name: storeOrder.buyer_name,
                        email: storeOrder.buyer_email
                    }
                };
                await handlePaymentFailedOrCanceled(context, 'failed');
            }
            return NextResponse.json({ received: true });
        }

        // 2. Try Donations (external_reference)
        const { data: donation } = referenceToMatch
            ? await supabaseServer.from('donations').select('*').eq('external_reference', referenceToMatch).maybeSingle()
            : await supabaseServer.from('donations').select('*').eq('payment_intent_id', token).maybeSingle();
        if (donation) {
            const review = await needsReview('donation', donation);
            if (review) return review;
            if (isSuccess) {
                const context: PaymentHandlerContext = {
                    supabaseServer,
                    amountCents: donation.amount_cents,
                    currency: donation.currency,
                    paymentReference: token,
                    externalReference: donation.external_reference,
                    method: 'reduniq',
                    metadata: {
                        type: 'donation',
                        userId: donation.user_id,
                        donorName: donation.donor_name,
                        donorEmail: donation.donor_email,
                        donorNif: donation.donor_nif,
                        donorAddress: donation.donor_address,
                        donorCity: donation.donor_city,
                        donorZip: donation.donor_zip,
                        donorCountry: donation.donor_country,
                        receiptRequired: donation.receipt_required,
                        locale: (donation.metadata as any)?.locale || 'pt',
                        reduniq_method: (donation.metadata as any)?.reduniq_method || null,
                        reduniqTransactionId: transactionId,
                        reduniqSolution: manualCheck.raw?.payment?.solution ?? null,
                    }
                };
                await handleDonationSuccess(context);
            } else if (isFailed) {
                const context: PaymentHandlerContext = {
                    supabaseServer,
                    amountCents: donation.amount_cents,
                    currency: donation.currency,
                    paymentReference: token,
                    externalReference: donation.external_reference,
                    method: 'reduniq',
                    metadata: { type: 'donation', userId: donation.user_id, reduniqTransactionId: transactionId }
                };
                await handlePaymentFailedOrCanceled(context, 'failed');
            }
            return NextResponse.json({ received: true });
        }

        // 3. Try Membership (pagamentos_quotas external_reference)
        const { data: quota } = referenceToMatch
            ? await supabaseServer.from('pagamentos_quotas').select('*').eq('external_reference', referenceToMatch).maybeSingle()
            : await supabaseServer.from('pagamentos_quotas').select('*').eq('payment_intent_id', token).maybeSingle();
        if (quota) {
            const review = await needsReview('quota', quota);
            if (review) return review;
            if (isSuccess) {
                const context: PaymentHandlerContext = {
                    supabaseServer,
                    amountCents: Math.round((quota.valor || 0) * 100),
                    currency: 'EUR',
                    paymentReference: token,
                    externalReference: quota.external_reference,
                    method: 'reduniq',
                    metadata: {
                        type: 'membership',
                        userId: quota.user_id,
                        reduniqTransactionId: transactionId,
                        locale: /\[locale:en\]/i.test(String(quota.notes || '')) ? 'en' : 'pt',
                    }
                };
                await handleMembershipSuccess(context);
                await syncQuotaAutopay(supabaseServer, quota.user_id);
            } else if (isFailed) {
                const context: PaymentHandlerContext = {
                    supabaseServer,
                    amountCents: Math.round((quota.valor || 0) * 100),
                    currency: 'EUR',
                    paymentReference: token,
                    externalReference: quota.external_reference,
                    method: 'reduniq',
                    metadata: { type: 'membership', userId: quota.user_id, reduniqTransactionId: transactionId }
                };
                await handlePaymentFailedOrCanceled(context, 'failed');
            }
            return NextResponse.json({ received: true });
        }

        // 4. Try Pilgrimages
        const { data: pilgrimagePayment } = referenceToMatch
            ? await supabaseServer.from('pilgrimage_payments').select('*').eq('external_reference', referenceToMatch).maybeSingle()
            : await supabaseServer.from('pilgrimage_payments').select('*').eq('payment_intent_id', token).maybeSingle();
        if (pilgrimagePayment) {
            const review = await needsReview('pilgrimage', pilgrimagePayment);
            if (review) return review;
            const context: PaymentHandlerContext = {
                supabaseServer,
                amountCents: Math.round((pilgrimagePayment.amount || 0) * 100),
                currency: 'EUR',
                paymentReference: token,
                externalReference: pilgrimagePayment.external_reference,
                method: 'reduniq',
                metadata: {
                    type: 'pilgrimage_payment',
                    booking_id: pilgrimagePayment.booking_id,
                    reduniqTransactionId: transactionId,
                    reduniqSolution: paymentSolution,
                    existingNotes: pilgrimagePayment.notes || null,
                }
            };

            if (isSuccess) {
                await handlePilgrimageSuccess(context);
                await syncBookingAutopay(supabaseServer, pilgrimagePayment.booking_id);
            } else if (isFailed) {
                await handlePaymentFailedOrCanceled(context, 'failed');
            }
            return NextResponse.json({ received: true });
        }

        // 5. Try Auctions.
        // Auctions don't persist the orderRef — checkout only stores the Reduniq
        // token (or transactionId) in payment_intent_id. The webhook already holds
        // the verified token, so match on that. (The previous orderRef-based `.or()`
        // never matched and could even abort the query with an invalid-uuid cast.)
        const auctionCandidates = Array.from(
            new Set([token, transactionId].filter(Boolean).map(String)),
        );
        const { data: auctionItem } = auctionCandidates.length
            ? await supabaseServer.from('auction_items').select('*').in('payment_intent_id', auctionCandidates).maybeSingle()
            : { data: null };

        if (auctionItem) {
            const review = await needsReview('auction', auctionItem);
            if (review) return review;
            // current_bid / starting_price are already stored in cents.
            const context: PaymentHandlerContext = {
                supabaseServer,
                amountCents: auctionItem.current_bid || auctionItem.starting_price || 0,
                currency: 'EUR',
                paymentReference: token,
                externalReference: auctionItem.id,
                method: 'reduniq',
                metadata: {
                    type: 'auction',
                    auctionItemId: auctionItem.id,
                    reduniqTransactionId: transactionId
                }
            };

            if (isSuccess) {
                await handleAuctionSuccess(context);
                console.log(`[Reduniq Webhook] Leilão marcado como pago: ${auctionItem.id}`);
            } else if (isFailed) {
                // Declined payment keeps the item in awaiting_payment so the winner
                // can retry within the 48h window. The cron defaults it after the deadline.
                console.log(`[Reduniq Webhook] Pagamento de leilão falhou (mantém awaiting_payment p/ retry): ${auctionItem.id}`);
            }
            return NextResponse.json({ received: true });
        }

        console.warn('[Reduniq Webhook] Reference not found', referenceToMatch || '(none)');

        return NextResponse.json({ received: true, status: 'ignored_unknown_ref' });

    } catch (err: any) {
        console.error('[Reduniq Webhook] Failed:', err?.message);
        return NextResponse.json({ message: 'Internal Error' }, { status: 500 });
    }
}
