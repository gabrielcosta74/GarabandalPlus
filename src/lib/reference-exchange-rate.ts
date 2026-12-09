export async function fetchReferenceExchangeRate(currency: 'BRL' | 'USD'): Promise<number | null> {
    try {
        const response = await fetch(
            `https://api.frankfurter.app/latest?from=EUR&to=${currency}`,
            { next: { revalidate: 3600 }, signal: AbortSignal.timeout(2500) },
        );
        if (!response.ok) return null;
        const data = await response.json();
        const rate: unknown = data?.rates?.[currency];
        return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
    } catch {
        return null;
    }
}
