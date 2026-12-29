'use client';

import { useId, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Minus, Plus } from 'lucide-react';
import type { Product } from '../../../app/loja-online/data';
import type { AppLocale } from '../../../lib/locale-routing';
import { CONTROL, Collapse } from '../../auth/fields';
import { useSiteLocale } from '../../../contexts/LocaleContext';
import { COPY, workOf, spanishShelf, spanishProductPath } from './content';
import type { CheckoutCopy } from './checkoutCopy';
import { Cover, isDigital, productHref } from './parts';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

export type CartEntry = Product & { cartKey: string; qty: number; total: number; baseTotal: number; basePrice: number; variantName?: string; promoActive: boolean };

/** Título e linha de apoio de um livro, iguais aos da loja. */
function describe(item: CartEntry, locale: AppLocale, spanish: boolean) {
    const copy = spanish ? spanishShelf : COPY[locale === 'en' ? 'en' : 'pt'];
    const work = workOf(item.id);
    const language = work && (work.key === 'guia' && work.edition === 'pt' ? copy.page.bilingual : copy.editions[work.edition]);
    return {
        title: (work && copy.works[work.key]?.title) || item.name,
        meta: [isDigital(item) ? copy.page.digital : copy.page.printed, language, item.variantName].filter(Boolean),
    };
}

/** Um valor que muda a rolar: sobe quando aumenta, desce quando diminui. */
export function Roll({ value, children }: { value: number; children: ReactNode }) {
    const [state, setState] = useState({ value, from: '0' });
    if (state.value !== value) setState({ value, from: value > state.value ? '60%' : '-60%' });
    return <span key={value} className="checkout-roll" style={{ '--checkout-roll': state.from } as CSSProperties}>{children}</span>;
}

export function Steps({ step, copy, onGo }: { step: number; copy: CheckoutCopy; onGo: (step: number) => void }) {
    return (
        <nav aria-label={copy.stepsLabel}>
            <ol className="flex gap-2 sm:gap-3">
                {copy.steps.map((name, index) => {
                    const id = index + 1;
                    const done = step > id;
                    const label = <span className="flex items-center gap-1.5">{done && <Check size={16} strokeWidth={2.6} aria-hidden className="shrink-0 text-brand" />}{name}</span>;
                    return (
                        <li key={name} aria-current={step === id ? 'step' : undefined} className="flex-1 sm:max-w-44">
                            <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-ink/10"><span className={`block h-full origin-left rounded-full bg-brand transition-transform duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${step >= id ? '' : 'scale-x-0'}`} /></span>
                            {done
                                ? <button type="button" onClick={() => onGo(id)} className={`flex min-h-11 cursor-pointer items-center rounded text-left text-[15px]! font-semibold! hover:underline ${FOCUS}`}>{label}</button>
                                : <span className={`flex min-h-11 items-center text-[15px] ${step === id ? 'font-semibold' : 'text-muted'}`}>{label}</span>}
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}

export function CartLine({ item, locale, copy, format, owned, onQty }: { item: CartEntry; locale: AppLocale; copy: CheckoutCopy; format: (eur: number) => string; owned: boolean; onQty: (qty: number) => void }) {
    const spanish = useSiteLocale().locale === 'es';
    const page = (spanish ? spanishShelf : COPY[locale === 'en' ? 'en' : 'pt']).page;
    const { title, meta } = describe(item, locale, spanish);
    const digital = isDigital(item);
    const [leaving, setLeaving] = useState(false);
    // Primeiro a linha fecha-se, só depois sai do carrinho.
    const remove = () => {
        if (leaving) return;
        setLeaving(true);
        window.setTimeout(() => onQty(0), 400);
    };
    const step = 'flex size-11 cursor-pointer items-center justify-center rounded-full transition duration-200 hover:bg-paper motion-safe:active:scale-90 disabled:cursor-default disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-brand';
    return (
        <li>
            <Collapse open={!leaving}>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 border-b border-ink/10 py-6 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-x-7 sm:py-8">
            <div className="relative aspect-[4/5] self-start overflow-hidden rounded-xl bg-paper sm:rounded-2xl"><Cover product={item} sizes="128px" /></div>
            <div className="flex min-w-0 flex-col">
                <div className="flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:justify-between">
                    <div className="min-w-0">
                        <h2 className="text-lg font-semibold leading-snug tracking-[-0.02em] text-balance sm:text-xl">
                            <Link href={spanish ? spanishProductPath(item.id) : productHref(locale)(item)} className={`rounded underline-offset-4 hover:underline ${FOCUS}`}>{title}</Link>
                        </h2>
                        <p className="mt-1 text-[15px] leading-relaxed text-muted">{meta.join(', ')}</p>
                    </div>
                    <p className="shrink-0 tabular-nums sm:text-right">
                        <span className="text-lg font-semibold tracking-[-0.02em] sm:text-xl"><Roll value={item.total}>{format(item.total)}</Roll></span>
                        {item.promoActive && <s className="ml-2 text-[15px] text-muted">{format(item.baseTotal)}</s>}
                        {item.qty > 1 && <span className="ml-2 text-[15px] text-muted sm:ml-0 sm:mt-1 sm:block">{format(item.price)} {copy.each}</span>}
                    </p>
                </div>
                {owned && <p className="mt-3 rounded-xl bg-paper px-4 py-3 text-[15px]">{copy.owned}</p>}
                <div className="mt-auto flex items-center gap-4 pt-4">
                    {/* Um PDF compra-se uma vez; o seletor só aparece se já houver mais de um. */}
                    {(!digital || item.qty > 1) && (
                        <div role="group" aria-label={`${page.quantity}: ${title}`} className="flex h-12 items-center rounded-full border border-ink/15">
                            <button type="button" onClick={() => onQty(item.qty - 1)} disabled={item.qty === 1} aria-label={page.less} className={step}><Minus size={18} aria-hidden /></button>
                            <span aria-live="polite" className="w-7 text-center text-base font-semibold tabular-nums"><Roll value={item.qty}>{item.qty}</Roll></span>
                            <button type="button" onClick={() => onQty(item.qty + 1)} disabled={digital || (typeof item.stock === 'number' && item.qty >= item.stock)} aria-label={page.more} className={step}><Plus size={18} aria-hidden /></button>
                        </div>
                    )}
                    <button type="button" onClick={remove} aria-label={`${copy.remove}: ${title}`} className={`min-h-11 cursor-pointer rounded text-[15px]! font-semibold! text-muted underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink ${FOCUS}`}>{copy.remove}</button>
                </div>
            </div>
            </div>
            </Collapse>
        </li>
    );
}

/** Os livros em tamanho pequeno, para acompanhar os dados e o pagamento. */
export function MiniLines({ items, locale, format }: { items: CartEntry[]; locale: AppLocale; format: (eur: number) => string }) {
    const spanish = useSiteLocale().locale === 'es';
    return (
        <ul className="mt-5 space-y-4 border-b border-ink/10 pb-6">
            {items.map((item) => (
                <li key={item.cartKey} className="flex items-center gap-4">
                    <div className="relative h-16 w-[3.25rem] shrink-0 overflow-hidden rounded-lg bg-white"><Cover product={item} sizes="52px" onWhite /></div>
                    <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{describe(item, locale, spanish).title}{item.qty > 1 && <span className="font-normal text-muted"> × {item.qty}</span>}</p>
                    <p className="shrink-0 text-[15px] tabular-nums">{format(item.total)}</p>
                </li>
            ))}
        </ul>
    );
}

export function SummaryRow({ label, note, children }: { label: string; note?: string | null; children: ReactNode }) {
    return (
        <div className="flex items-baseline justify-between gap-6">
            <dt className="text-muted">{label}{note && <span className="block text-[15px]">{note}</span>}</dt>
            <dd className="shrink-0 font-semibold tabular-nums">{children}</dd>
        </div>
    );
}

export function FormSection({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
    return (
        <section className="border-t border-ink/10 py-9 first-of-type:border-0 first-of-type:pt-0">
            <h2 className="text-2xl font-semibold tracking-[-0.03em]">{title}</h2>
            {text && <p className="mt-1.5 text-[17px] text-muted">{text}</p>}
            <div className="mt-6 grid gap-x-4 gap-y-5 sm:grid-cols-2">{children}</div>
        </section>
    );
}

function Label({ id, label, optional }: { id: string; label: string; optional?: string }) {
    return <label htmlFor={id} className="mb-2 block text-[15px] font-semibold">{label}{optional && <span className="font-normal text-muted"> ({optional})</span>}</label>;
}

export function Field({ label, optional, wide, children, ...input }: { label: string; optional?: string; wide?: boolean; children?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
    const id = useId();
    return (
        <div className={`relative ${wide ? 'sm:col-span-2' : ''}`}>
            <Label id={id} label={label} optional={optional} />
            <input id={id} type="text" required={!optional} className={CONTROL} {...input} />
            {children}
        </div>
    );
}

export function SelectField({ label, children, ...select }: { label: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
    const id = useId();
    return (
        <div className="sm:col-span-2">
            <Label id={id} label={label} />
            <div className="relative">
                <select id={id} className={`${CONTROL} cursor-pointer appearance-none bg-none pr-12`} {...select}>{children}</select>
                <ChevronDown size={20} aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted" />
            </div>
        </div>
    );
}
