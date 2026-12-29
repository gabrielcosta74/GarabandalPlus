'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { Product } from '../../../app/loja-online/data';
import type { AppLocale } from '../../../lib/locale-routing';
import { buildProductPath } from '../../../lib/slug';
import { inferIsDigitalProduct } from '../../../lib/product-kind';
import { applyStoreBookPromo } from '../../../lib/store-promo';
import { useCurrency } from '../../providers/CurrencyProvider';
import { buttonClass } from '../../home/ui';
import AddButton from './AddButton';
import { BARE_COVERS, COPY, spanishShelf } from './content';

export type Actions = { onAdd: (product: Product) => void; onOpen: (product: Product) => void };
/** Endereço da página de um livro; a pré-visualização usa outro. */
export type HrefFor = (product: Product) => string;
export const productHref = (locale: AppLocale): HrefFor => (product) => buildProductPath(product.id, product.name, locale);

export const isDigital = (product: Product) =>
    inferIsDigitalProduct({ isPhysical: product.isPhysical, typeId: product.type_id, category: product.category, name: product.name });

export const isSoldOut = (product: Product) => {
    if (isDigital(product)) return false;
    if (product.variants?.length) return !product.variants.some((variant: { stock?: number }) => (variant.stock ?? 0) > 0);
    return typeof product.stock === 'number' && product.stock <= 0;
};

export function Cover({ product, sizes, priority = false, alt = '', onWhite = false }: { product: Product; sizes: string; priority?: boolean; alt?: string; onWhite?: boolean }) {
    const bare = BARE_COVERS.has(product.id);
    return (
        <Image
            src={product.image}
            alt={alt}
            fill
            sizes={sizes}
            preload={priority}
            decoding={priority ? 'sync' : 'async'}
            className={`object-contain ${bare ? 'p-[5%] drop-shadow-[0_10px_14px_rgba(15,27,51,0.28)]' : onWhite ? 'brightness-[1.015]' : 'brightness-[1.015] mix-blend-multiply'}`}
        />
    );
}

const NUMBER_LOCALE = { EUR: ['pt-PT', 'en-IE'], BRL: ['pt-BR', 'pt-BR'], USD: ['en-US', 'en-US'] } as const;

/**
 * Preço numa só moeda: reais no Brasil, dólares nos Estados Unidos, euros no resto.
 * Sem arredondar, porque os livros são baratos e 5 reais fariam diferença.
 */
export function usePrice(locale: AppLocale) {
    const { currency, exchangeRate, isLoading } = useCurrency();
    const [waited, setWaited] = useState(false);
    useEffect(() => {
        const timer = window.setTimeout(() => setWaited(true), 2500);
        return () => window.clearTimeout(timer);
    }, []);
    // Se o câmbio não chegar, fica o preço em euros, que é o que se cobra.
    const shown = currency !== 'EUR' && exchangeRate ? currency : 'EUR';
    const format = (eur: number) => new Intl.NumberFormat(NUMBER_LOCALE[shown][locale === 'en' ? 1 : 0], { style: 'currency', currency: shown }).format(shown === 'EUR' ? eur : eur * exchangeRate!);
    return { format, currency: shown, ready: !isLoading || waited };
}

export function Price({ product, locale, large = false }: { product: Product; locale: AppLocale; large?: boolean }) {
    const { format, ready } = usePrice(locale);
    const promo = applyStoreBookPromo(product.price, product);
    return (
        <p className={`flex flex-wrap items-baseline gap-x-2.5 tabular-nums transition-opacity duration-200 ${ready ? '' : 'opacity-0'}`}>
            <span className={`font-semibold tracking-[-0.02em] text-ink ${large ? 'text-3xl' : 'text-xl'}`}>{format(promo.discountedPrice)}</span>
            {promo.active && <s className="text-base text-muted">{format(product.price)}</s>}
        </p>
    );
}

/** O IVA e, para quem não vê euros, em que moeda se cobra. */
export function PriceNote({ locale }: { locale: AppLocale }) {
    const { currency } = usePrice(locale);
    const copy = (useSiteLocale().locale === 'es' ? spanishShelf : COPY[locale === 'en' ? 'en' : 'pt']);
    return <p className="mt-1 text-[15px] text-muted">{copy.vat}{currency !== 'EUR' && `. ${copy.charged}`}</p>;
}

export function BuyButton({ product, locale, primary = false, onAdd, title, hrefFor = productHref(locale) }: { product: Product; locale: AppLocale; primary?: boolean; onAdd: Actions['onAdd']; title: string; hrefFor?: HrefFor }) {
    const copy = (useSiteLocale().locale === 'es' ? spanishShelf : COPY[locale === 'en' ? 'en' : 'pt']);
    const size = primary ? 'min-h-14 w-full px-9 text-[17px] sm:w-auto' : 'px-6';
    const className = buttonClass(primary ? 'primary' : 'secondary', size);

    if (isSoldOut(product)) {
        return <button type="button" disabled className={`${className} font-semibold! pointer-events-none opacity-45`}>{copy.soldOut}</button>;
    }
    if (product.variants?.length) {
        return <Link href={hrefFor(product)} className={className}>{copy.options}</Link>;
    }
    return <AddButton label={primary ? copy.add : copy.addShort} title={title} locale={locale} variant={primary ? 'primary' : 'secondary'} className={size} onClick={() => onAdd(product)} />;
}

export function BookCard({ product, title, text, meta, locale, onAdd, onOpen, hrefFor = productHref(locale) }: { product: Product; title: string; text: string; meta: string; locale: AppLocale; hrefFor?: HrefFor } & Actions) {
    return (
        <li className="relative grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-5 sm:flex sm:flex-col sm:items-stretch sm:gap-0">
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-paper">
                <Cover product={product} sizes="(min-width: 1024px) 350px, (min-width: 640px) 45vw, 40vw" />
            </div>
            <div className="flex flex-1 flex-col sm:pt-6">
                <h3 className="text-xl font-semibold leading-snug tracking-[-0.02em] text-balance sm:text-2xl">
                    {/* O título estende-se ao cartão todo; o botão fica por cima. */}
                    <Link
                        href={hrefFor(product)}
                        onClick={() => onOpen(product)}
                        className="underline-offset-4 after:absolute after:inset-0 after:rounded-2xl hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-brand"
                    >
                        {title}
                    </Link>
                </h3>
                <p className="mt-1.5 text-base leading-relaxed text-muted text-pretty sm:text-[17px]">{text}</p>
                {meta && <p className="mt-1.5 text-[15px] text-muted">{meta}</p>}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 sm:mt-auto sm:pt-6">
                    <Price product={product} locale={locale} />
                    <div className="relative z-10"><BuyButton product={product} locale={locale} onAdd={onAdd} title={title} hrefFor={hrefFor} /></div>
                </div>
            </div>
        </li>
    );
}

export function Row({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
    return (
        <div className="grid gap-2 border-b border-ink/10 py-6 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-8">
            <dt className="flex items-start gap-2.5 text-[17px] font-semibold tracking-[-0.01em] [&>img]:mt-1">{icon}{title}</dt>
            <dd className="text-[17px] leading-relaxed text-muted">{children}</dd>
        </div>
    );
}

export const LINK = 'font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
