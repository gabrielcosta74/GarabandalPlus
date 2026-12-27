"use client";

import { useState } from 'react';
import { FilePen } from 'lucide-react';

import type { ByHandPayment } from '../../../lib/factpt/by-hand';
import { cn } from '../../../lib/utils';
import { formatDate, formatMoney, SOURCE_META, TONE_CHIP } from './ui';

/** Payments from an earlier year with no FR: done by hand on FACT.pt, then registered here. */
export default function FactptByHandList({
    payments, busy, error, onRegister,
}: {
    payments: ByHandPayment[];
    busy: boolean;
    error: { id: string; message: string } | null;
    onRegister: (id: string, number: string) => void;
}) {
    if (!payments.length) return null;
    const total = payments.reduce((sum, payment) => sum + payment.amount, 0);
    const years = [...new Set(payments.map((payment) => payment.paidOn.slice(0, 4)))].join(' e ');
    return (
        <section
            className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            aria-label="Faturas por fazer à mão"
        >
            <header className="flex items-start gap-4 px-5 py-5">
                <span className={cn('flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ring-1 ring-inset', TONE_CHIP.amber)}>
                    <FilePen className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                    <h2 className="text-[18px] font-bold tracking-tight text-slate-900">
                        {payments.length === 1 ? `Um pagamento de ${years} sem fatura` : `${payments.length} pagamentos de ${years} sem fatura`}
                    </h2>
                    <p className="mt-1 max-w-[62ch] text-[14.5px] leading-relaxed text-slate-600">
                        São {formatMoney(total)} que a app já não fatura sozinha. Faça cada uma na FACT.pt, envie à pessoa e escreva aqui o número.
                    </p>
                </div>
            </header>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {payments.map((payment) => (
                    <ByHandRow
                        key={payment.id}
                        payment={payment}
                        busy={busy}
                        error={error?.id === payment.id ? error.message : null}
                        onRegister={onRegister}
                    />
                ))}
            </ul>
        </section>
    );
}

function ByHandRow({
    payment, busy, error, onRegister,
}: {
    payment: ByHandPayment;
    busy: boolean;
    error: string | null;
    onRegister: (id: string, number: string) => void;
}) {
    const [number, setNumber] = useState(payment.suggestion || '');
    const contact = [payment.nif ? `NIF ${payment.nif}` : 'Sem NIF', payment.email, payment.address].filter(Boolean).join(' · ');
    const inputId = `by-hand-${payment.id}`;
    return (
        <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
            <div className="min-w-0 flex-1 basis-72">
                <p className="flex flex-wrap items-baseline gap-x-2.5 text-[15px] font-semibold text-slate-900">
                    {payment.name}
                    <span className="tabular-nums">{formatMoney(payment.amount)}</span>
                </p>
                <p className="mt-0.5 text-[13.5px] text-slate-500">
                    {SOURCE_META[payment.sourceType].label} · pago a {formatDate(`${payment.paidOn}T12:00:00Z`)}
                </p>
                <p className="mt-0.5 break-words text-[13.5px] text-slate-500">{contact}</p>
                {payment.suggestion && (
                    <p className="mt-1 text-[13.5px] font-medium text-sky-800">
                        A {payment.suggestion} já existe na FACT.pt com este nome e valor. Confirme se é esta.
                    </p>
                )}
            </div>
            <form
                className="flex w-full flex-wrap items-center gap-2.5 sm:w-[290px]"
                onSubmit={(event) => { event.preventDefault(); onRegister(payment.id, number); }}
            >
                <label htmlFor={inputId} className="sr-only">Número da fatura de {payment.name}</label>
                <input
                    id={inputId}
                    value={number}
                    onChange={(event) => setNumber(event.target.value)}
                    placeholder="N.º da fatura"
                    autoComplete="off"
                    aria-invalid={!!error}
                    aria-describedby={error ? `${inputId}-error` : undefined}
                    className={cn(
                        'h-10 min-w-0 flex-1 rounded-xl border bg-white px-3 text-[16px] tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-slate-100 sm:text-[14px]',
                        error ? 'border-rose-300' : 'border-slate-200 focus:border-slate-400',
                    )}
                />
                <button
                    type="submit"
                    disabled={busy || !number.trim()}
                    className="h-10 rounded-xl bg-slate-900 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    Já está feita
                </button>
                {error && <p id={`${inputId}-error`} role="alert" className="basis-full text-[13.5px] font-medium text-rose-700">{error}</p>}
            </form>
        </li>
    );
}
