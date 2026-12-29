import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';
import { getAppUrl } from '../../../../lib/config';
import { reduniqClient } from '../../../../lib/reduniq/client';
import { REDUNIQ_SOLUTIONS } from '../../../../lib/payment-options';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { inferRequestLocale } from '../../../../lib/locale-routing';
import {
    buildPilgrimageReduniqFeeNote,
    calculatePilgrimageReduniqCharge,
    resolvePilgrimagePaymentKind,
} from '../../../../lib/pilgrimage-reduniq-fees';
import { createSupabaseServerClient } from '../../../../lib/auth-utils';
import { getPrivatePilgrimageTestUserId } from '../../../../lib/pilgrimage-private-test';
import {
    fiscalBillingErrorMessage,
    fiscalBillingMissingFields,
    normalizeFiscalBilling,
} from '../../../../lib/fiscal-billing';
import {
    loadPilgrimageBillingProfile,
    pilgrimageBillingSnapshot,
    savePilgrimageBillingProfile,
} from '../../../../lib/pilgrimage-billing';
import { bookingInstallments } from '../../../../lib/booking-autopay-plan';
import { autopayMessage } from '../../../../lib/booking-autopay-messages';
import { AutopayError, autopayEnabled, openAutopayCheckout } from '../../../../lib/reduniq/booking-autopay';

const normalizeRedirectUrl = (candidate: string, baseOrigin: string): string => {
    const raw = String(candidate || '').trim();
    if (!raw) throw new Error('URL de pagamento vazia.');

    let parsed: URL | null = null;
    try {
        parsed = new URL(raw);
    } catch {
        try {
            parsed = new URL(raw, baseOrigin);
        } catch {
            throw new Error('URL de pagamento inválida.');
        }
    }

    if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) {
        throw new Error('URL de pagamento inválida.');
    }

    return parsed.toString();
};

const toSafeCheckoutError = (error: unknown): string => {
    const raw = (error as any)?.message ? String((error as any).message) : 'Erro ao iniciar pagamento.';
    if (raw.toLowerCase().includes('expected pattern')) {
        return 'Configuração de pagamento inválida. Contacte o suporte.';
    }
    return raw;
};

export async function POST(req: Request) {
    try {
        const locale = inferRequestLocale(req);
        // Return path must map to the REAL route for each locale. The EN slug is
        // `/en/pilgrimages/registration`; the PT route is `/peregrinacoes/inscricao`
        // (not a locale-prefixed copy of the EN slug). Using withLocalePrefix here
        // produced `/pilgrimages/registration/{id}` for PT, which is a 404.
        const bookingPathBase = locale === 'en'
            ? '/en/pilgrimages/registration'
            : '/peregrinacoes/inscricao';
        const rateLimit = checkRateLimit(req, {
            keyPrefix: 'payments-checkout',
            windowMs: 60_000,
            max: 20
        });
        if (!rateLimit.allowed) {
            return NextResponse.json(
                { error: 'Too many requests' },
                {
                    status: 429,
                    headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) }
                }
            );
        }

        if (!supabaseServer) {
            console.error("Supabase Server Client missing");
            return NextResponse.json({ error: "Erro interno de configuração" }, { status: 500 });
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

        if (!supabaseUrl || !serviceRoleKey) {
            console.error("Supabase credentials missing");
            return NextResponse.json({ error: "Erro interno de configuração" }, { status: 500 });
        }

        const { createClient } = require('@supabase/supabase-js');
        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false,
            }
        });

        const body = await req.json();
        const bookingId = typeof body?.bookingId === 'string' ? body.bookingId : null;
        const viewToken = typeof body?.viewToken === 'string' ? body.viewToken : null;
        const hasBillingOverride = Boolean(body?.billing && typeof body.billing === 'object');
        const priceType = body?.priceType === 'deposit' ? 'deposit' : 'full';
        const provider = body?.provider === 'reduniq' ? 'reduniq' : null;
        const requestedOptionId = String(body?.paymentOptionId || '');
        // A página da Reduniq do método escolhido. Sem método conhecido, abre a lista geral.
        const solution = Object.entries(REDUNIQ_SOLUTIONS).find(([id]) => id === requestedOptionId)?.[1];
        // `pilgrimage_payments.method` só aceita estes quatro: o Apple Pay fica como cartão.
        const paymentOptionId = [
            'reduniq_card',
            'reduniq_mbway',
            'reduniq_pix',
            'reduniq_multibanco',
        ].includes(requestedOptionId)
            ? requestedOptionId
            : 'reduniq_card';
        const dryRun = body?.dryRun === true;
        const requestedAmountRaw = Number(body?.amountToPay);
        const requestedAmount = Number.isFinite(requestedAmountRaw) && requestedAmountRaw > 0
            ? Math.round(requestedAmountRaw * 100) / 100
            : null;

        if (!bookingId) {
            return NextResponse.json({ error: 'bookingId em falta.' }, { status: 400 });
        }

        if (!provider) {
            return NextResponse.json(
                { error: 'Nas peregrinações, os pagamentos online estão disponíveis apenas via Reduniq.' },
                { status: 400 },
            );
        }

        // 1. Fetch Booking Details
        const { data: booking, error: bookingError } = await supabaseAdmin
            .from('bookings')
            .select(`
                *,
                pilgrimage:pilgrimages(title, deposit_value, pricing_config),
                pilgrims(id, full_name, email, address, postal_code, city, country, cpf_nif, created_at),
                payments:pilgrimage_payments(amount, status, deleted)
            `)
            .eq('id', bookingId)
            .single();

        if (bookingError || !booking) {
            return NextResponse.json({ error: "Reserva não encontrada" }, { status: 404 });
        }

        const sessionClient = await createSupabaseServerClient();
        const { data: { user } } = await sessionClient.auth.getUser();
        const ownsBooking = user?.id === booking.user_id;
        const hasValidViewToken = Boolean(viewToken && booking.view_token === viewToken);
        if (!ownsBooking && !hasValidViewToken) {
            return NextResponse.json({ error: 'Reserva não encontrada' }, { status: 404 });
        }

        const privateTestUserId = getPrivatePilgrimageTestUserId(booking.pilgrimage);
        if (privateTestUserId) {
            if (
                !user
                || user.id !== privateTestUserId
                || booking.user_id !== privateTestUserId
            ) {
                return NextResponse.json(
                    { error: 'Reserva não encontrada' },
                    { status: 404 },
                );
            }
        }

        const billing = hasBillingOverride
            ? normalizeFiscalBilling(body.billing)
            : await loadPilgrimageBillingProfile(supabaseAdmin, booking);
        const missingBillingFields = fiscalBillingMissingFields(billing);
        if (missingBillingFields.length > 0) {
            return NextResponse.json(
                {
                    error: fiscalBillingErrorMessage(
                        missingBillingFields,
                        locale === 'en',
                        billing.country,
                    ),
                    fields: missingBillingFields,
                },
                { status: 400 },
            );
        }

        // 2. Determine Amount
        let amountToPay = 0;
        let lineItemTitle = `Pagamento - ${booking.pilgrimage.title}`;

        const total = Number(booking.total_amount) || 0;
        const successfulStatuses = ['verified', 'succeeded', 'paid', 'manual'];
        const successfulPaidFromPayments = (booking.payments || [])
            .filter((p: any) => (
                !p?.deleted
                && successfulStatuses.includes(String(p?.status || '').toLowerCase())
            ))
            .reduce((sum: number, p: any) => sum + (Number(p?.amount) || 0), 0);
        const paid = Math.max(Number(booking.paid_amount) || 0, successfulPaidFromPayments);
        const deposit = Number(booking.pilgrimage.deposit_value) || 0;
        const paymentKind = resolvePilgrimagePaymentKind(priceType, paid, deposit);

        if (priceType === 'deposit') {
            amountToPay = deposit - paid; // Pay remaining deposit
            lineItemTitle = paymentKind === 'installment'
                ? `Prestação - ${booking.pilgrimage.title}`
                : `Sinal - ${booking.pilgrimage.title}`;
        } else {
            // Full Payment
            amountToPay = total - paid;
            lineItemTitle = paymentKind === 'balance'
                ? `Valor Restante - ${booking.pilgrimage.title}`
                : `Pagamento Total - ${booking.pilgrimage.title}`;
        }

        const totalRemaining = Math.max(0, Math.round((total - paid) * 100) / 100);

        if (requestedAmount !== null) {
            if (requestedAmount > totalRemaining + 0.009) {
                return NextResponse.json({ error: "Valor inválido para pagamento." }, { status: 400 });
            }
            amountToPay = requestedAmount;
            lineItemTitle = `Pagamento - ${booking.pilgrimage.title}`;
        }

        if (amountToPay <= 0) {
            return NextResponse.json({ error: "Valor já liquidado." }, { status: 400 });
        }

        const safeAmountToPay = Math.round(amountToPay * 100) / 100;
        const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
        const proto = req.headers.get('x-forwarded-proto') || 'https';
        const requestOrigin = req.headers.get('origin') || (host ? `${proto}://${host}` : '');
        const appOrigin = getAppUrl();
        const originCandidates = Array.from(
            new Set(
                [requestOrigin, appOrigin]
                    .map((value) => String(value || '').trim().replace(/\/$/, ''))
                    .filter(Boolean),
            ),
        );
        const fallbackOrigin = originCandidates[0] || 'http://localhost:3000';
        const nowIso = new Date().toISOString();
        const bookingPrefix = String(booking.id || '').slice(0, 8);
        const isLocalHost = fallbackOrigin.includes('localhost') || fallbackOrigin.includes('127.0.0.1');
        const allowDryRun = dryRun && (process.env.NODE_ENV !== 'production' || isLocalHost);

        const orderRef = `pil${bookingPrefix}${Date.now().toString().slice(-8)}`;
        const safeDescription = `Peregrinacao ${bookingPrefix}`;
        const charge = calculatePilgrimageReduniqCharge(safeAmountToPay);
        const chargedAmount = charge.chargedAmount;
        const feeNote = buildPilgrimageReduniqFeeNote(safeAmountToPay);

        if (allowDryRun) {
            return NextResponse.json({
                dryRun: true,
                provider: 'reduniq',
                terminalMode: solution ? 'direct' : 'general',
                solution: solution ?? null,
                bookingId: booking.id,
                priceType,
                lineItemTitle,
                baseAmount: safeAmountToPay,
                feeAmount: charge.feeAmount,
                chargedAmount,
                totalRemaining,
                orderRefPreview: orderRef,
                notesPreview: `${feeNote} | Tipo: ${paymentKind}`,
                billingPreview: billing,
            });
        }

        if (body?.autopay === true) {
            // Guardar o cartão para as próximas prestações. Só com o cartão, e só se ficar alguma por pagar.
            const baseCents = Math.round(safeAmountToPay * 100);
            if (requestedOptionId !== 'reduniq_card' || !autopayEnabled(booking.id) || bookingInstallments(booking, baseCents).length === 0) {
                return NextResponse.json({ error: autopayMessage('not_allowed', locale === 'en') }, { status: 409 });
            }
            await savePilgrimageBillingProfile(supabaseAdmin, booking, billing);
            try {
                return NextResponse.json({ url: await openAutopayCheckout(supabaseAdmin, { booking, baseCents, locale: locale === 'en' ? 'en' : 'pt', billing }) });
            } catch (problem) {
                if (!(problem instanceof AutopayError)) throw problem;
                return NextResponse.json({ error: autopayMessage(problem.code, locale === 'en') }, { status: 502 });
            }
        }

        await savePilgrimageBillingProfile(supabaseAdmin, booking, billing);

        let initResult: any = null;
        let selectedOrigin = fallbackOrigin;

        for (const candidateOrigin of originCandidates.length ? originCandidates : [fallbackOrigin]) {
            const successUrl = `${candidateOrigin}${bookingPathBase}/${booking.id}?provider=reduniq&orderRef=${orderRef}&status=success`;
            const cancelUrl = `${candidateOrigin}${bookingPathBase}/${booking.id}?provider=reduniq&orderRef=${orderRef}&status=failed&canceled=true`;
            const notificationUrl = `${candidateOrigin}/api/webhooks/reduniq`;

            const attemptInit = async (method?: number) => reduniqClient.initiatePayment({
                amount: chargedAmount,
                orderRef,
                returnUrlOk: successUrl,
                returnUrlError: cancelUrl,
                notificationUrl,
                description: safeDescription,
                languageCode: locale === 'en' ? 'eng' : 'por',
                action: 101,
                solution: method,
            });

            if (solution) {
                initResult = await attemptInit(solution);
                if (initResult?.success && initResult?.url) {
                    selectedOrigin = candidateOrigin;
                    break;
                }
                // Método recusado: abre a lista geral, para a pessoa conseguir pagar na mesma.
                console.warn('[Reduniq][Pilgrimage] Method page rejected; opening the general list.', {
                    solution,
                    resultCode: initResult?.resultCode,
                });
            }

            initResult = await attemptInit();
            if (initResult?.success && initResult?.url) {
                selectedOrigin = candidateOrigin;
                break;
            }
        }

        if (!initResult?.success || !initResult?.url) {
            console.error('[Reduniq][Pilgrimage] Init failed', {
                error: initResult?.error,
                resultCode: initResult?.resultCode,
                bookingId: booking.id,
                orderRef,
                baseAmount: safeAmountToPay,
                chargedAmount,
                originCandidates,
            });
            return NextResponse.json(
                { error: toSafeCheckoutError(initResult?.error || 'Falha ao iniciar pagamento Reduniq.') },
                { status: 502 },
            );
        }

        const { error: pendingPaymentError } = await supabaseAdmin
            .from('pilgrimage_payments')
            .insert({
                booking_id: booking.id,
                user_id: booking.user_id,
                amount: safeAmountToPay,
                processing_fee_amount: charge.feeAmount,
                method: paymentOptionId,
                status: 'pending',
                payment_intent_id: initResult.token || initResult.transactionId || orderRef,
                external_reference: orderRef,
                created_at: nowIso,
                notes: `${feeNote} | Tipo: ${paymentKind}`,
                ...pilgrimageBillingSnapshot(billing),
            });

        if (pendingPaymentError) {
            console.error('[Reduniq][Pilgrimage] Pending payment persistence failed', {
                bookingId: booking.id,
                orderRef,
                code: pendingPaymentError.code,
                message: pendingPaymentError.message,
            });
            return NextResponse.json(
                {
                    error: 'Não foi possível preparar o registo do pagamento. Não foi efetuada qualquer cobrança; tenta novamente.',
                },
                { status: 500 },
            );
        }

        const normalizedGatewayUrl = normalizeRedirectUrl(initResult.url, selectedOrigin);
        return NextResponse.json({ url: normalizedGatewayUrl, orderRef });

    } catch (error: any) {
        console.error("Checkout Error:", error);
        return NextResponse.json({ error: toSafeCheckoutError(error) }, { status: 500 });
    }
}
