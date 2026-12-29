import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../lib/supabase';
import { requireAuth } from '../../../../lib/auth-utils';
import { getSignedUrl } from '../../../../lib/receipt-utils';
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
import { syncBookingAutopay } from '../../../../lib/reduniq/booking-autopay';

/**
 * POST /api/payments/upload-receipt
 * 
 * SECURITY: Requires authentication and booking ownership
 */
export async function POST(req: Request) {
    if (!supabaseServer) {
        return NextResponse.json({ error: "Server Configuration Error" }, { status: 500 });
    }

    const MAX_RECEIPT_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
    const ALLOWED_MIME_TYPES = new Set([
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'image/heic',
        'image/heif',
        'application/pdf'
    ]);

    try {
        const body = await req.json();
        const { bookingId, fileData, fileName, fileType, installmentLabel, installmentAmount, token } = body;
        const hasBillingOverride = Boolean(body?.billing && typeof body.billing === 'object');
        const parsedAmount = typeof installmentAmount === 'number' ? installmentAmount : Number(installmentAmount);
        const hasAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;

        console.log(`📂 [API Upload] Receipt for Booking ${bookingId}, Installment: ${installmentLabel}`);
        console.log(`💰 [API Upload] Received installmentAmount:`, installmentAmount, `(type: ${typeof installmentAmount})`);

        if (!bookingId || !fileData || !fileName) {
            return NextResponse.json({ error: "Missing data" }, { status: 400 });
        }

        const { data: booking, error: bookingError } = await supabaseServer
            .from('bookings')
            .select(`
                id,
                user_id,
                view_token,
                pilgrims(id, full_name, email, address, postal_code, city, country, cpf_nif, created_at)
            `)
            .eq('id', bookingId)
            .single();

        if (bookingError || !booking) {
            return NextResponse.json({ error: 'Reserva não encontrada.' }, { status: 404 });
        }

        let userId: string;

        // SECURITY: Two authentication modes
        if (token) {
            // MODE 1: Token-based authentication (for users accessing via URL token)
            if (booking.view_token !== token) {
                console.error(`❌ [API Upload] Invalid token for booking ${bookingId}`);
                return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
            }

            userId = booking.user_id;
            console.log(`✅ [API Upload] Token validated for user ${userId}`);
        } else {
            // MODE 2: Session-based authentication (for logged in users)
            const { user } = await requireAuth();

            if (booking.user_id !== user.id) {
                console.error(`❌ [API Upload] User ${user.id} does not own booking ${bookingId}`);
                return NextResponse.json({ error: "Forbidden" }, { status: 403 });
            }

            userId = user.id;
        }

        const billing = hasBillingOverride
            ? normalizeFiscalBilling(body.billing)
            : await loadPilgrimageBillingProfile(supabaseServer, booking);
        const missingBillingFields = fiscalBillingMissingFields(billing);
        if (missingBillingFields.length > 0) {
            return NextResponse.json(
                {
                    error: fiscalBillingErrorMessage(
                        missingBillingFields,
                        false,
                        billing.country,
                    ),
                    fields: missingBillingFields,
                },
                { status: 400 },
            );
        }

        if (hasBillingOverride) {
            await savePilgrimageBillingProfile(supabaseServer, booking, billing);
        }
        const billingSnapshot = pilgrimageBillingSnapshot(billing);

        // 1. Convert base64 to Buffer
        const buffer = Buffer.from(fileData, 'base64');

        if (buffer.length > MAX_RECEIPT_SIZE_BYTES) {
            return NextResponse.json({ error: "Ficheiro demasiado grande (máximo 10MB)." }, { status: 413 });
        }

        if (fileType && !ALLOWED_MIME_TYPES.has(String(fileType).toLowerCase())) {
            return NextResponse.json({ error: "Tipo de ficheiro inválido. Use JPG, PNG, WEBP, HEIC ou PDF." }, { status: 415 });
        }

        // SECURITY: User-scoped path inside receipts bucket
        const filePath = `${userId}/${bookingId}/${Date.now()}_${fileName}`;

        // 2. Upload to Supabase Storage using service role (authenticated path upload)
        const { data: uploadData, error: uploadError } = await supabaseServer.storage
            .from('receipts')
            .upload(filePath, buffer, {
                contentType: fileType,
                upsert: true
            });

        if (uploadError) {
            console.error("❌ Upload Error:", uploadError);
            return NextResponse.json({ error: "Falha ao carregar o ficheiro." }, { status: 500 });
        }

        // 3. Create signed URL for immediate preview/download.
        // We keep DB value as storage path because bucket is private.
        const signedUrl = await getSignedUrl(filePath, 'receipts', 3600);

        // 4. Try to Update Existing Pending Payment First
        let updated = false;

        const { data: existingPayment } = await supabaseServer
            .from('pilgrimage_payments')
            .select('id')
            .eq('booking_id', bookingId)
            .eq('user_id', userId) // SECURITY: Double-check user ownership
            .eq('method', 'bank_transfer')
            .in('status', ['pending', 'pending_verification'])
            .order('created_at', { ascending: false })
            .limit(1)
            .single();

        if (existingPayment) {
            const updatePayload: Record<string, any> = {
                receipt_url: filePath,
                status: 'verifying',
                verified_at: new Date().toISOString(),
                notes: `Comprovativo enviado: ${installmentLabel || 'Pagamento Inscrição'}`,
                ...billingSnapshot,
            };

            if (hasAmount) {
                updatePayload.amount = parsedAmount;
            }

            const { error: updateError } = await supabaseServer
                .from('pilgrimage_payments')
                .update(updatePayload)
                .eq('id', existingPayment.id);

            if (!updateError) updated = true;
        }

        // 5. If no pending payment found, INSERT a new record
        if (!updated) {
            const { error: insertError } = await supabaseServer
                .from('pilgrimage_payments')
                .insert({
                    booking_id: bookingId,
                    user_id: userId, // SECURITY: Use authenticated user ID
                    amount: hasAmount ? parsedAmount : 0,
                    method: 'bank_transfer',
                    status: 'verifying',
                    receipt_url: filePath,
                    created_at: new Date().toISOString(),
                    notes: `Novo Comprovativo (Sem registo prévio): ${installmentLabel || 'Pagamento'}`,
                    ...billingSnapshot,
                });

            if (insertError) {
                console.error("❌ Failed to insert new payment record with receipt:", insertError);
                return NextResponse.json({ error: "Erro ao registar comprovativo." }, { status: 500 });
            }
        }

        // Com um comprovativo por confirmar, o cartão não é cobrado.
        await syncBookingAutopay(supabaseServer, bookingId);
        return NextResponse.json({ success: true, url: signedUrl || null, path: filePath });

    } catch (error: any) {
        console.error("🚨 Receipt Upload Error:", error);

        // Handle authentication errors
        if (error.message === 'Unauthorized') {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}
