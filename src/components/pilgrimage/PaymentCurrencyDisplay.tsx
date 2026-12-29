"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { useCurrency } from '../providers/CurrencyProvider';
import BookingSheet from '../booking/BookingSheet';
import s from '../booking/sheet.module.css';

export type HistoryPoint = {
    date: string;
    rate: number;
};

type HistoryResponse = {
    currency: 'BRL' | 'USD';
    points: HistoryPoint[];
    fallback?: boolean;
};

type PaymentCurrencyDisplayProps = {
    amountInEur: number;
    label: string;
    isEn?: boolean;
};

const ExchangeRateChart = dynamic(() => import('./ExchangeRateChart'), {
    ssr: false,
    loading: () => <div className="h-[220px] animate-pulse rounded-2xl bg-paper" />,
});

const CURRENCY_OPTIONS = [
    { code: 'EUR' as const, flag: '🇪🇺', pt: 'Euro', en: 'Euro' },
    { code: 'BRL' as const, flag: '🇧🇷', pt: 'Real brasileiro', en: 'Brazilian real' },
    { code: 'USD' as const, flag: '🇺🇸', pt: 'Dólar americano', en: 'US dollar' },
];

const formatRate = (rate: number, currency: string) =>
    new Intl.NumberFormat(currency === 'BRL' ? 'pt-BR' : 'en-US', {
        minimumFractionDigits: currency === 'BRL' ? 2 : 3,
        maximumFractionDigits: currency === 'BRL' ? 2 : 3,
    }).format(rate);

export function LocalizedPilgrimageAmount({
    amountInEur,
    isEn = false,
    className = '',
    eurClassName = '',
    convertedClassName = '',
}: {
    amountInEur: number;
    isEn?: boolean;
    className?: string;
    eurClassName?: string;
    convertedClassName?: string;
}) {
    const { formatEUR, formatConverted, currency, isLoading } = useCurrency();
    const converted = formatConverted(amountInEur);

    return (
        <span className={`inline-flex flex-col ${className}`}>
            <span className={eurClassName}>{formatEUR(amountInEur)}</span>
            {!isLoading && converted && (
                <span className={`text-sm text-muted ${convertedClassName}`}>
                    ≈ {converted}
                </span>
            )}
            <span className="sr-only">
                {currency === 'EUR'
                    ? (isEn ? 'Fixed price in euros' : 'Preço fixo em euros')
                    : (isEn ? `Indicative conversion to ${currency}` : `Conversão indicativa para ${currency}`)}
            </span>
        </span>
    );
}

export default function PaymentCurrencyDisplay({
    amountInEur,
    label,
    isEn = false,
}: PaymentCurrencyDisplayProps) {
    const { currency, formatEUR, formatConverted, isLoading, setPreferredCurrency } = useCurrency();
    const [isOpen, setIsOpen] = useState(false);
    const [history, setHistory] = useState<HistoryResponse | null>(null);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState(false);
    const converted = formatConverted(amountInEur);

    const loadHistory = useCallback(async (target: string) => {
        if (target === 'EUR') return;
        setHistoryLoading(true);
        setHistoryError(false);
        try {
            const response = await fetch(`/api/exchange-rate/history?currency=${target}&days=30`);
            const data = await response.json();
            if (!response.ok || !Array.isArray(data?.points) || data.points.length < 2) {
                throw new Error('Invalid exchange-rate history');
            }
            setHistory(data);
        } catch {
            setHistoryError(true);
        } finally {
            setHistoryLoading(false);
        }
    }, []);

    // Load (or reload) the chart whenever the sheet is open on a non-euro currency.
    useEffect(() => {
        if (!isOpen || currency === 'EUR') return;
        if (history?.currency === currency || historyLoading) return;
        void loadHistory(currency);
    }, [isOpen, currency, history, historyLoading, loadHistory]);

    const stats = useMemo(() => {
        const points = history?.points || [];
        if (points.length < 2) return null;
        const first = points[0].rate;
        const latest = points[points.length - 1].rate;
        return {
            latest,
            change: ((latest - first) / first) * 100,
            min: Math.min(...points.map((point) => point.rate)),
            max: Math.max(...points.map((point) => point.rate)),
        };
    }, [history]);

    const showChart = currency !== 'EUR' && history?.currency === currency && stats && !historyLoading;

    return (
        <>
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="mx-auto flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium text-muted hover:text-ink"
            >
                {currency === 'EUR' ? (
                    isEn ? 'See it in R$ or US$' : 'Ver em R$ ou US$'
                ) : isLoading || !converted ? (
                    <span className="inline-block h-3.5 w-24 animate-pulse rounded bg-line" />
                ) : (
                    <>≈ {converted} {isEn ? "at today's rate" : 'ao câmbio de hoje'}</>
                )}
                <ChevronDown className="h-4 w-4 shrink-0" />
            </button>

            <BookingSheet
                open={isOpen}
                onClose={() => setIsOpen(false)}
                isEn={isEn}
                title={isEn ? 'Currency' : 'Moeda'}
                intro={`${label}: ${formatEUR(amountInEur)}`}
            >
                <div className={s.choices}>
                    {CURRENCY_OPTIONS.map((option) => (
                        <button key={option.code} type="button" aria-pressed={option.code === currency} onClick={() => setPreferredCurrency(option.code)}>
                            <b className="text-2xl" aria-hidden="true">{option.flag}</b>
                            <span>
                                <b>{isEn ? option.en : option.pt}</b>
                                <small>{option.code}</small>
                            </span>
                            {option.code === currency && <Check size={19} strokeWidth={3} />}
                        </button>
                    ))}
                </div>

                {currency !== 'EUR' && (
                    <div className="mt-6">
                        <p className={s.quiet}>{isEn ? 'Estimated value' : 'Valor estimado'}</p>
                        <p className={s.big}>{converted ? `≈ ${converted}` : <span className="inline-block h-6 w-32 animate-pulse rounded bg-line" />}</p>
                        {stats && (
                            <p className={s.quiet}>
                                1 EUR = {formatRate(stats.latest, currency)} {currency}
                                {` (${stats.change >= 0 ? '+' : ''}${stats.change.toFixed(2)}% ${isEn ? 'in 30 days' : 'em 30 dias'})`}
                            </p>
                        )}
                        <div className="mt-4">
                            {historyLoading && (
                                <div className="flex h-[260px] items-center justify-center gap-2 text-muted">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    {isEn ? 'Loading rates…' : 'A carregar o câmbio…'}
                                </div>
                            )}
                            {historyError && !historyLoading && (
                                <div className="flex flex-col items-start gap-3">
                                    <p>{isEn ? 'Rate history is unavailable right now.' : 'O histórico do câmbio está indisponível.'}</p>
                                    <button type="button" className={s.small} onClick={() => void loadHistory(currency)}>
                                        {isEn ? 'Try again' : 'Tentar novamente'}
                                    </button>
                                </div>
                            )}
                            {showChart && history && <ExchangeRateChart points={history.points} currency={currency} isEn={isEn} />}
                        </div>
                    </div>
                )}
                <p className={s.note}>
                    {isEn
                        ? 'You are always charged in euros. Your bank sets the final rate.'
                        : 'A cobrança é sempre em euros. O câmbio final é o do teu banco.'}
                </p>
            </BookingSheet>
        </>
    );
}
