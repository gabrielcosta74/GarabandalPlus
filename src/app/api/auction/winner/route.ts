import { NextResponse } from 'next/server';
import { PROOF_ANSWERS, readProof } from '../../../../lib/payment-proofs';
import { checkRateLimit } from '../../../../lib/rate-limit';
import { supabaseServer } from '../../../../lib/supabase';

/**
 * POST /api/auction/winner
 * Winner submits shipping details, as JSON:
 *   { item_id, shipping_name, shipping_address, shipping_city, shipping_postal, shipping_phone? }
 * or the proof of the bank transfer, with the file as the body and ?item_id= in the address.
 */
export async function POST(req: Request) {
    if (!supabaseServer) {
        return NextResponse.json({ error: 'Server config error' }, { status: 500 });
    }

    // Authenticate
    const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: authData, error: authError } = await supabaseServer.auth.getUser(token);
    if (authError || !authData?.user) {
        return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const userId = authData.user.id;

    const receiptFor = new URL(req.url).searchParams.get('item_id');
    let body: any = {};
    if (!receiptFor) {
        try {
            body = await req.json();
        } catch {
            return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
        }
    }

    const item_id = receiptFor || body.item_id;
    if (!item_id) {
        return NextResponse.json({ error: 'item_id required' }, { status: 400 });
    }

    // Verify this user is the winner
    const { data: item, error: itemError } = await supabaseServer
        .from('auction_items')
        .select('id, winner_id, status, shipping_info')
        .eq('id', item_id)
        .single();

    if (itemError || !item) {
        return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    if (item.winner_id !== userId) {
        return NextResponse.json({ error: 'You are not the winner of this item.' }, { status: 403 });
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };

    // Shipping info → store in dedicated jsonb column (merge with existing)
    if (body.shipping_name && body.shipping_address && body.shipping_city && body.shipping_postal) {
        updates.shipping_info = {
            ...(item.shipping_info || {}),
            name: String(body.shipping_name).slice(0, 200),
            address: String(body.shipping_address).slice(0, 300),
            city: String(body.shipping_city).slice(0, 100),
            postal: String(body.shipping_postal).slice(0, 20),
            phone: body.shipping_phone ? String(body.shipping_phone).slice(0, 30) : null,
            submitted_at: new Date().toISOString(),
        };
    }

    if (receiptFor) {
        if (!checkRateLimit(req, { keyPrefix: 'auction-receipt', windowMs: 10 * 60_000, max: 10 }).allowed) {
            return NextResponse.json({ error: 'Muitos pedidos seguidos. Tente daqui a uns minutos.' }, { status: 429 });
        }

        const receipt = await readProof(req);
        if (typeof receipt === 'string') {
            const { status, message } = PROOF_ANSWERS[receipt];
            return NextResponse.json({ error: message }, { status });
        }

        const filePath = `auction-receipts/${userId}/${item.id}/${Date.now()}.${receipt.extension}`;
        const { error: uploadError } = await supabaseServer.storage
            .from('receipts')
            .upload(filePath, receipt.bytes, { contentType: receipt.mime });

        if (uploadError) {
            console.error('[Auction Winner] Upload error:', uploadError);
            return NextResponse.json({ error: 'Erro ao enviar ficheiro.' }, { status: 500 });
        }

        updates.receipt_url = filePath;
    }

    if (Object.keys(updates).length > 1) {
        const { error: updateError } = await supabaseServer
            .from('auction_items')
            .update(updates)
            .eq('id', item_id);

        if (updateError) {
            console.error('[Auction Winner] Update error:', updateError);
            return NextResponse.json({ error: 'Erro ao guardar dados.' }, { status: 500 });
        }
    }

    return NextResponse.json({ success: true });
}
