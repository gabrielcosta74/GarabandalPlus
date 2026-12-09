import { NextRequest, NextResponse } from 'next/server';
import { fetchReferenceExchangeRate } from '../../../lib/reference-exchange-rate';

// Fallback rates EUR → target (updated manually when API is unavailable)
const FALLBACK_RATES: Record<string, number> = {
    BRL: 6.15,
    USD: 1.08,
};

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const currency = searchParams.get('currency');

    if (currency !== 'BRL' && currency !== 'USD') {
        return NextResponse.json({ error: 'Invalid currency' }, { status: 400 });
    }

    const rate = await fetchReferenceExchangeRate(currency);
    if (rate !== null) {
        return NextResponse.json(
            { rate, currency, fetchedAt: new Date().toISOString() },
            { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } }
        );
    }

    return NextResponse.json(
        { rate: FALLBACK_RATES[currency], currency, fallback: true },
        { headers: { 'Cache-Control': 'public, s-maxage=300' } }
    );
}
