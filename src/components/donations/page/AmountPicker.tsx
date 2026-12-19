'use client';

import { useId, type Ref } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { useCurrency } from '../../providers/CurrencyProvider';
import { formatAmount, type DonationCopy } from './content';
import { EUROS, formatMoney, parseAmount, STEPS, toEuros, type Unit } from './money';

const ROUND = 'flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-ink shadow-[0_2px_10px_-2px_rgba(15,27,51,0.16)] transition-[transform,box-shadow] duration-200 hover:shadow-[0_6px_18px_-4px_rgba(15,27,51,0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-90 disabled:cursor-not-allowed disabled:opacity-35';

/**
 * Um só número, grande e editável, com − e +. Pode começar vazio: mostra um 0
 * apagado até a pessoa escolher.
 */
export default function AmountPicker({
    copy,
    isEn,
    value,
    onChange,
    inputRef,
    presets,
    unit = EUROS,
}: {
    copy: DonationCopy;
    isEn: boolean;
    value: string;
    onChange: (next: string) => void;
    inputRef: Ref<HTMLInputElement>;
    /** Valores prontos a escolher, por baixo do número. */
    presets?: readonly number[];
    /** Moeda em que se escolhe. A cobrança é sempre em euros. */
    unit?: Unit;
}) {
    const id = useId();
    const number = useAnimationControls();
    const { formatConverted } = useCurrency();
    const amount = parseAmount(value);
    const euros = toEuros(amount, unit);
    const inEuros = unit.currency === 'EUR';
    const symbolFirst = !inEuros || isEn;
    const symbol = unit.currency === 'BRL' ? 'R$' : unit.currency === 'USD' ? '$' : '€';
    const converted = inEuros && amount ? formatConverted(amount) : null;
    const previous = [...STEPS[unit.currency]].reverse().find((step) => step < amount);
    const next = STEPS[unit.currency].find((step) => step > amount);

    const step = (to: number, direction: 1 | -1) => {
        onChange(String(to));
        number.set({ y: direction * 14, opacity: 0.3 });
        number.start({ y: 0, opacity: 1, transition: { type: 'spring', bounce: 0.2, duration: 0.4 } });
    };

    return (
        <>
            <label htmlFor={id} className="sr-only">{copy.give.question}</label>
            <div className="flex items-center justify-between gap-2 rounded-full bg-paper p-2.5">
                <button type="button" aria-label={copy.give.less} disabled={!previous} onClick={() => previous && step(previous, -1)} className={ROUND}>
                    <svg viewBox="0 0 24 24" className="h-6 w-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M5 12h14" /></svg>
                </button>
                {/* Tocar em qualquer ponto entre os botões abre o teclado. */}
                <label htmlFor={id} className="flex h-16 min-w-0 flex-1 cursor-text items-center justify-center">
                    <motion.span
                        animate={number}
                        className={`flex min-w-0 items-baseline justify-center border-b-2 border-transparent font-semibold leading-none tracking-[-0.045em] tabular-nums transition-colors focus-within:border-brand ${value.length > 4 ? 'text-[2.25rem]' : 'text-[2.75rem]'}`}
                    >
                        {symbolFirst && <span aria-hidden className={`${amount ? '' : 'text-ink/30'} ${unit.currency === 'BRL' ? 'mr-1.5 text-2xl tracking-[-0.02em]' : ''}`}>{symbol}</span>}
                        <input
                            ref={inputRef}
                            id={id}
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            placeholder="0"
                            value={value}
                            onFocus={(event) => event.target.select()}
                            onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, '').slice(0, 7))}
                            aria-describedby={`${id}-hint`}
                            style={{ width: `${Math.max(value.length, 1) + 0.15}ch` }}
                            className="min-w-0 max-w-full bg-transparent text-center outline-none placeholder:text-ink/30"
                        />
                        {!symbolFirst && <span aria-hidden className={`ml-2 ${amount ? '' : 'text-ink/30'}`}>{symbol}</span>}
                    </motion.span>
                </label>
                <button type="button" aria-label={copy.give.more} disabled={!next} onClick={() => next && step(next, 1)} className={ROUND}>
                    <svg viewBox="0 0 24 24" className="h-6 w-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M5 12h14M12 5v14" /></svg>
                </button>
            </div>
            {presets && (
                <div role="group" aria-label={copy.give.question} className="mt-3 grid grid-cols-3 gap-2">
                    {presets.map((preset) => (
                        <button
                            key={preset}
                            type="button"
                            aria-pressed={preset === amount}
                            onClick={() => step(preset, preset < amount ? -1 : 1)}
                            className="h-14 cursor-pointer rounded-2xl bg-white text-ink shadow-[inset_0_0_0_1.5px_var(--color-line)] transition-[background-color,box-shadow,transform] duration-200 hover:shadow-[inset_0_0_0_1.5px_#8b95a8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.97] aria-pressed:bg-brand-50 aria-pressed:shadow-[inset_0_0_0_2px_var(--color-brand)]"
                        >
                            <span className="whitespace-nowrap text-[clamp(0.9375rem,4.3vw,1.125rem)] font-semibold tracking-[-0.02em] tabular-nums">{formatMoney(preset, unit.currency, isEn)}</span>
                        </button>
                    ))}
                </div>
            )}
            <p id={`${id}-hint`} className="mt-3 text-center text-[15px] text-muted">
                {!inEuros && euros ? copy.give.charged(formatAmount(euros, isEn)) : copy.give.hint}{converted && <> <span className="whitespace-nowrap">({copy.give.about} {converted})</span></>}
            </p>
        </>
    );
}
