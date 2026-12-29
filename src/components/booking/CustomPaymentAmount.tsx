"use client";

import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale } from '../../contexts/LocaleContext';
import { buildInstallmentAmountChoices } from '../../lib/pilgrimage-payment-selection';
import s from './booking.module.css';

interface CustomPaymentAmountProps {
    suggestedAmount: number;
    minAmount: number;
    maxAmount: number;
    minLabel: string;
    remainingInstallmentAmounts: number[];
    formatPrice: (value: number) => string;
    active: boolean;
    customAmount: number | null;
    onChange: (amount: number | null) => void;
    /** Rendered right under the amount — used for the local-currency estimate. */
    belowAmount?: ReactNode;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export type PaymentPreviewStep = {
    label: string;
    settles: boolean;
    applied: number;
    expected: number;
    paidBefore: number;
    paidAfter: number;
};

/**
 * Works out how a payment cascades over the deposit and the installments,
 * plus the balance left afterwards. Shared by the amount picker and the
 * payment summary so both always tell the same story.
 */
export function buildPaymentPreview({
    amount,
    paymentPlan,
    depositValue,
    paidAmount,
    maxAmount,
    isEn,
}: {
    amount: number;
    paymentPlan: Array<{ date: string; amount: number }>;
    depositValue: number;
    paidAmount: number;
    maxAmount: number;
    isEn: boolean;
}): { steps: PaymentPreviewStep[]; balanceAfter: number } | null {
    if (!Number.isFinite(amount) || amount <= 0) return null;

    const sequence: Array<{ label: string; expected: number }> = [
        { label: isEn ? 'Registration fee' : 'Taxa de inscrição', expected: depositValue },
        ...paymentPlan.map((p, idx) => ({
            label: `${isEn ? 'Installment' : 'Prestação'} ${idx + 1}`,
            expected: Number(p.amount) || 0,
        })),
    ];

    let remainingPaid = paidAmount;
    const alreadyCovered: number[] = sequence.map(({ expected }) => {
        const used = Math.min(remainingPaid, expected);
        remainingPaid -= used;
        return used;
    });

    let remainingNew = amount;
    const steps: PaymentPreviewStep[] = [];

    for (let i = 0; i < sequence.length; i++) {
        if (remainingNew <= 0.0001) break;
        const { label, expected } = sequence[i];
        const before = alreadyCovered[i];
        const stillNeeded = Math.max(0, expected - before);
        if (stillNeeded <= 0.0001) continue;
        const apply = Math.min(remainingNew, stillNeeded);
        remainingNew = round2(remainingNew - apply);
        const after = round2(before + apply);
        steps.push({
            label,
            expected,
            paidBefore: before,
            paidAfter: after,
            applied: round2(apply),
            settles: after >= expected - 0.009,
        });
    }

    return { steps, balanceAfter: round2(Math.max(0, maxAmount - amount)) };
}

/** 462.5 escreve-se «462,50»; 925 fica «925». */
const asText = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2).replace('.', ','));

export default function CustomPaymentAmount({
    suggestedAmount,
    minAmount,
    maxAmount,
    minLabel,
    remainingInstallmentAmounts,
    formatPrice,
    active,
    customAmount,
    onChange,
    belowAmount,
}: CustomPaymentAmountProps) {
    const { locale } = useLocale();
    const isEn = locale === 'en';

    const safeMin = round2(Math.max(0, minAmount));
    const safeMax = round2(Math.max(0, maxAmount));

    // Initialise input with current custom amount (if any) or the suggested one.
    const initial = active && customAmount != null ? customAmount : suggestedAmount;
    const [inputValue, setInputValue] = useState<string>(
        asText(round2(initial))
    );

    // Keep input in sync when the suggested amount changes externally (e.g. after a refresh)
    // but only while the user has not typed something different.
    const lastSuggestedRef = useRef(suggestedAmount);
    useEffect(() => {
        if (lastSuggestedRef.current !== suggestedAmount && !active) {
            setInputValue(asText(round2(suggestedAmount)));
            lastSuggestedRef.current = suggestedAmount;
        }
    }, [suggestedAmount, active]);

    const parsed = useMemo(() => {
        const cleaned = inputValue.trim().replace(/\s+/g, '').replace(',', '.');
        if (!cleaned) return null;
        const n = Number(cleaned);
        if (!Number.isFinite(n)) return null;
        return round2(n);
    }, [inputValue]);

    const error: string | null = useMemo(() => {
        if (parsed === null) return null;
        if (parsed <= 0) {
            return isEn ? 'Enter a valid amount.' : 'Introduz um valor válido.';
        }
        if (parsed < safeMin - 0.009) {
            return isEn
                ? `Minimum is ${formatPrice(safeMin)} (${minLabel}).`
                : `O mínimo é ${formatPrice(safeMin)} (${minLabel}).`;
        }
        if (parsed > safeMax + 0.009) {
            return isEn
                ? `Maximum is ${formatPrice(safeMax)} (outstanding).`
                : `O máximo é ${formatPrice(safeMax)} (saldo em falta).`;
        }
        return null;
    }, [parsed, safeMin, safeMax, formatPrice, isEn, minLabel]);

    const valid = parsed !== null && !error;

    // Push the effective custom amount up to the parent. Only mark it as "custom"
    // (i.e. different from the suggested default) when the value actually differs.
    useEffect(() => {
        if (valid && parsed != null) {
            const isDifferentFromSuggested = Math.abs(parsed - suggestedAmount) > 0.009;
            onChange(isDifferentFromSuggested ? parsed : null);
        } else {
            onChange(null);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [parsed, valid, suggestedAmount]);

    // Build dynamic chips from the actual outstanding installment amounts. The
    // final installment can differ by a few cents because of plan rounding.
    const chips = useMemo(() => {
        return buildInstallmentAmountChoices({
            remainingAmounts: remainingInstallmentAmounts,
            maxAmount: safeMax,
        }).map((choice) => ({
            label: choice.count === null
                ? (isEn ? 'Everything' : 'Tudo')
                : `${choice.count} ${isEn
                    ? (choice.count === 1 ? 'installment' : 'installments')
                    : (choice.count === 1 ? 'prestação' : 'prestações')}`,
            value: choice.amount,
        }));
    }, [remainingInstallmentAmounts, safeMax, isEn]);

    const isSelectedChip = (val: number) => parsed != null && Math.abs(parsed - val) < 0.009;

    const handleChip = (value: number) => {
        const v = round2(Math.min(Math.max(value, safeMin), safeMax));
        setInputValue(asText(v));
    };

    return (
        <div>
            {/* O próprio número é o campo: toca-se nele para escrever outro valor. */}
            <label className={s.amount} data-wrong={Boolean(error)} data-long={inputValue.length > 7}>
                {/* O espelho dá ao campo a largura certa, para o valor ficar mesmo ao centro. */}
                <span className={s.field} data-value={inputValue || '0'}>
                <input
                    id="custom-pay-input"
                    type="text"
                    inputMode="decimal"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label={isEn ? 'Amount to pay' : 'Valor a pagar'}
                    aria-invalid={error ? true : undefined}
                    size={1}
                />
                </span>
                <span>€</span>
            </label>

            <div className={s.under}>
                <label htmlFor="custom-pay-input" className={s.link}>{isEn ? 'Other amount' : 'Outro valor'}</label>
                {belowAmount}
            </div>
            {error && <p className={s.hint} role="alert">{error}</p>}

            {chips.length > 1 && (
                <div className={s.quick} data-count={chips.length} role="group" aria-label={isEn ? 'How many installments?' : 'Quantas prestações queres pagar?'}>
                    {chips.map((chip) => (
                        <button
                            key={chip.value}
                            type="button"
                            onClick={() => handleChip(chip.value)}
                            aria-pressed={isSelectedChip(chip.value)}
                        >
                            {chip.label}
                            <b>{formatPrice(chip.value)}</b>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
