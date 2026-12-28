import { NextResponse } from 'next/server';
import { PROOF_ANSWERS, readProof, saveDonationProof } from '../../../../lib/payment-proofs';
import { checkRateLimit } from '../../../../lib/rate-limit';

/**
 * POST /api/donations/proof
 * The file is the request body. Open to donors without an account.
 * Answers { path }, which /api/donations/manual then checks and keeps.
 */
export async function POST(request: Request) {
    const limit = checkRateLimit(request, { keyPrefix: 'donation-proof', windowMs: 10 * 60_000, max: 10 });
    if (!limit.allowed) {
        return NextResponse.json(
            { message: 'Muitos pedidos seguidos. Tente daqui a uns minutos.' },
            { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
        );
    }

    try {
        const proof = await readProof(request);
        if (typeof proof === 'string') {
            const { status, message } = PROOF_ANSWERS[proof];
            return NextResponse.json({ message }, { status });
        }
        return NextResponse.json({ path: await saveDonationProof(proof) });
    } catch (error) {
        console.error('Erro em /api/donations/proof:', error);
        return NextResponse.json({ message: 'Não foi possível guardar o comprovativo. Tente novamente.' }, { status: 500 });
    }
}
