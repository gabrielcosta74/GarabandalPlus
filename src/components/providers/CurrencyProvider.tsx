'use client';

import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import {
    convertReferencePrice,
    detectReferenceCurrency,
    formatReferencePrice,
    getExchangeRate,
    type ReferenceCurrency as Currency,
} from '../../lib/currency';

interface CurrencyContextType {
    currency: Currency;
    isLoading: boolean;
    /** Quanto vale 1 € na moeda atual; `null` enquanto o câmbio não chega. */
    exchangeRate: number | null;
    formatPrice: (amountInEur: number) => string;
    convertPrice: (amountInEur: number) => number;
    formatEUR: (amountInEur: number) => string;
    formatConverted: (amountInEur: number) => string | null;
    /** Lets the user pick the reference currency manually (persisted in localStorage). */
    setPreferredCurrency: (next: Currency) => void;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

export function CurrencyProvider({ children }: { children: ReactNode }) {
    const [currency, setCurrency] = useState<Currency>('EUR');
    const [rate, setRate] = useState<number>(1);
    // Which currency the rate above belongs to — avoids converting with a stale
    // rate for a split second right after the currency changes.
    const [rateCurrency, setRateCurrency] = useState<Currency>('EUR');
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const initCurrency = async () => {
            try {
                let targetCurrency: Currency = 'EUR';

                if (typeof window !== 'undefined') {
                    // 0. Check URL Override
                    const searchParams = new URLSearchParams(window.location.search);
                    const forcedCurrency = searchParams.get('currency') || searchParams.get('currecy');

                    if (forcedCurrency === 'BRL' || forcedCurrency === 'EUR' || forcedCurrency === 'USD') {
                        targetCurrency = forcedCurrency as Currency;
                        localStorage.setItem('gplus_preferred_currency', targetCurrency);
                    } else {
                        // 1. Check LocalStorage Persistent Preference
                        const savedCurrency = localStorage.getItem('gplus_preferred_currency');
                        if (savedCurrency === 'BRL' || savedCurrency === 'EUR' || savedCurrency === 'USD') {
                            targetCurrency = savedCurrency as Currency;
                        } else {
                            targetCurrency = detectReferenceCurrency(
                                Intl.DateTimeFormat().resolvedOptions().timeZone || '',
                                navigator.language || '',
                            );
                        }
                    }
                }

                setCurrency(targetCurrency);
                if (targetCurrency !== 'EUR') {
                    const fetchedRate = await getExchangeRate(targetCurrency);
                    setRate(fetchedRate);
                }
                setRateCurrency(targetCurrency);
            } catch (error) {
                console.error("Failed to detect currency:", error);
            } finally {
                setIsLoading(false);
            }
        };

        initCurrency();
    }, []);

    const setPreferredCurrency = useCallback((next: Currency) => {
        setCurrency((previous) => {
            if (previous === next) return previous;

            if (typeof window !== 'undefined') {
                try {
                    localStorage.setItem('gplus_preferred_currency', next);
                } catch { /* ignore localStorage errors */ }
            }

            if (next === 'EUR') {
                setRate(1);
                setRateCurrency('EUR');
            } else {
                setIsLoading(true);
                getExchangeRate(next)
                    .then((fetchedRate) => {
                        setRate(fetchedRate);
                        setRateCurrency(next);
                    })
                    .catch(() => setRateCurrency(next))
                    .finally(() => setIsLoading(false));
            }

            return next;
        });
    }, []);

    // True while the fetched rate does not yet match the selected currency.
    const rateIsStale = currency !== 'EUR' && rateCurrency !== currency;

    const convertPrice = (amountInEur: number) => {
        if (currency === 'EUR') return amountInEur;
        return convertReferencePrice(amountInEur, currency, rate);
    };

    const formatEUR = (amountInEur: number) => {
        return new Intl.NumberFormat('pt-PT', {
            style: 'currency',
            currency: 'EUR',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(amountInEur);
    };

    const formatPrice = (amountInEur: number) => {
        const finalAmount = convertPrice(amountInEur);

        if (currency === 'EUR') {
            return formatEUR(amountInEur);
        }

        return formatReferencePrice(finalAmount, currency);
    };

    const formatConverted = (amountInEur: number) => {
        if (currency === 'EUR' || rateIsStale) return null;
        return formatPrice(amountInEur);
    };

    return (
        <CurrencyContext.Provider value={{ currency, isLoading, exchangeRate: rateIsStale ? null : rate, formatPrice, convertPrice, formatEUR, formatConverted, setPreferredCurrency }}>
            {children}
        </CurrencyContext.Provider>
    );
}

const DEFAULT_CURRENCY_CONTEXT: CurrencyContextType = {
    currency: 'EUR',
    isLoading: false,
    exchangeRate: 1,
    formatEUR: (amount) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount),
    formatPrice: (amount) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount),
    convertPrice: (amount) => amount,
    formatConverted: () => null,
    setPreferredCurrency: () => {},
};

export function useCurrency() {
    const context = useContext(CurrencyContext);
    return context ?? DEFAULT_CURRENCY_CONTEXT;
}
