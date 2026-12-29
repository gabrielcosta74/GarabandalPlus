'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronLeft, Globe, Minus, Plus } from 'lucide-react';
import type { Product } from '../../../app/loja-online/data';
import type { AppLocale } from '../../../lib/locale-routing';
import { getAdditionalProductImageUrls } from '../../../lib/store-merchandising';
import { getStoreHomePath } from '../../../lib/store-i18n';
import { CONTAINER, H2_CLASS, Section, buttonClass } from '../../home/ui';
import AddButton from './AddButton';
import { COPY, spanishShelf, spanishProductPath, arrangeProducts, EDITIONS, workOf, spanishDiaryDescription } from './content';
import Countries, { Flag } from './Countries';
import Gallery from './Gallery';
import PaymentMethods from './PaymentMethods';
import { BookCard, LINK, Price, PriceNote, Row, isDigital, isSoldOut, productHref, type Actions, type HrefFor } from './parts';

export type Variant = { sku: string; name: string; stock?: number };
type Props = {
    product: Product;
    /** Todos os produtos ativos: servem para a outra língua e para «Outros livros». */
    products: Product[];
    locale: AppLocale;
    onAddToCart: (qty: number, variant?: Variant) => void;
    storeHref?: string;
    hrefFor?: HrefFor;
} & Actions;

/** A página de um livro. É só apresentação: o carrinho e as estatísticas ficam em quem a usa. */
export default function BookPage({ product, products, locale, onAddToCart, onAdd, onOpen, storeHref: customStore, hrefFor: customHref }: Props) {
    const isEn = locale === 'en';
    const spanish = useSiteLocale().locale === 'es';
    const hrefFor: HrefFor = customHref ?? (spanish ? (item) => spanishProductPath(item.id) : productHref(locale));
    const storeHref = customStore ?? (spanish ? '/es/tienda' : getStoreHomePath(locale));
    const copy = spanish ? spanishShelf : COPY[isEn ? 'en' : 'pt'];
    const page = copy.page;
    const work = workOf(product.id);
    const text = work && copy.works[work.key];
    const title = text?.title ?? product.name;
    const digital = isDigital(product);
    const soldOut = isSoldOut(product);
    const variants = (product.variants ?? []) as Variant[];
    const meta = (product.metadata ?? {}) as Record<string, string | number | undefined>;

    const { featured, digital: works, others } = arrangeProducts(products);
    const editions = works.find((item) => item.key === work?.key)?.editions ?? {};
    const samples = getAdditionalProductImageUrls(product.id, product.metadata, product.image).slice(0, 4);
    const related = [
        ...(featured && featured.id !== product.id ? [{ key: 'livro', product: featured }] : []),
        ...works.filter((item) => item.key !== work?.key).flatMap((item) => {
            const other = item.editions[spanish ? 'es' : work?.edition ?? (isEn ? 'en' : 'pt')] ?? item.editions.pt ?? item.editions.en;
            return other ? [{ key: item.key, product: other }] : [];
        }),
        ...others.filter((item) => item.id !== product.id).map((item) => ({ key: '', product: item })),
    ].slice(0, 3);

    const [qty, setQty] = useState(1);
    const [sku, setSku] = useState<string | undefined>(() => (variants.find((item) => digital || (item.stock ?? 0) > 0) ?? variants[0])?.sku);
    const [buyVisible, setBuyVisible] = useState(true);
    const buyRow = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const row = buyRow.current;
        if (!row) return;
        const observer = new IntersectionObserver(([entry]) => setBuyVisible(entry.isIntersecting));
        observer.observe(row);
        return () => observer.disconnect();
    }, []);

    const add = () => onAddToCart(qty, variants.find((item) => item.sku === sku));
    const language = !work ? null : work.key === 'guia' && work.edition === 'pt' ? page.bilingual : copy.editions[work.edition];
    const details = [
        [page.labels.author, meta.author],
        [page.labels.publisher, meta.publisher],
        [page.labels.pages, meta.pages],
        [page.labels.language, language],
        [page.labels.format, digital ? page.formats.digital : work ? page.formats.printed : null],
        [page.labels.isbn, meta.isbn],
    ].filter(([, value]) => value);
    const cardMeta = (item: Product) => (isDigital(item) ? `PDF${item.metadata?.pages ? `, ${item.metadata.pages} ${copy.pages}` : ''}` : `${copy.printed}${item.metadata?.pages ? `, ${item.metadata.pages} ${copy.pages}` : ''}`);

    return (
        <main className="home-page min-h-screen bg-white text-ink">
            <section aria-labelledby="book-title" className="pb-16 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] md:pb-24 lg:pt-28">
                <div className={CONTAINER}>
                    <Link href={storeHref} className="-ml-1.5 mb-3 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"><ChevronLeft size={20} aria-hidden />{page.store}</Link>
                    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
                        <Gallery key={product.id} product={product} title={title} samples={samples} locale={locale} />

                        <div className="lg:py-2">
                            <p className="text-[15px] font-semibold text-brand-700">{digital ? page.digital : page.printed}</p>
                            <h1 id="book-title" className="mt-2.5 text-[clamp(2.125rem,1.6rem+1.9vw,3.125rem)] font-semibold leading-[1.06] tracking-[-0.04em] text-balance">{title}</h1>
                            {meta.author && <p className="mt-3 text-[17px] text-muted">{page.by} {meta.author}</p>}
                            {text && <p className="mt-5 text-lg leading-relaxed text-pretty">{text.text}</p>}

                            {Object.keys(editions).length > 1 && (
                                <nav aria-label={copy.language} className="mt-6">
                                    <p className="mb-2.5 text-[15px] font-semibold">{copy.language}</p>
                                    <div className="inline-flex flex-wrap rounded-3xl bg-paper p-1.5">
                                        {EDITIONS.filter((value) => editions[value]).map((value) => (
                                            <Link key={value} href={hrefFor(editions[value]!)} aria-current={work?.edition === value ? 'page' : undefined} className={`flex h-12 items-center rounded-full px-3 text-sm sm:px-5 sm:text-base font-semibold focus-visible:outline-2 focus-visible:outline-brand ${work?.edition === value ? 'bg-white text-ink shadow-[0_2px_8px_-2px_rgba(15,27,51,0.2)]' : 'text-muted hover:text-ink'}`}>{copy.editions[value]}</Link>
                                        ))}
                                    </div>
                                </nav>
                            )}

                            {variants.length > 0 && (
                                <fieldset className="mt-6">
                                    <legend className="mb-2.5 text-[15px] font-semibold">{page.option}</legend>
                                    <div className="flex flex-wrap gap-2.5">
                                        {variants.map((item) => (
                                            <label key={item.sku} className="cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40">
                                                <input type="radio" name="book-variant" value={item.sku} checked={sku === item.sku} disabled={!digital && (item.stock ?? 0) <= 0} onChange={() => setSku(item.sku)} className="peer sr-only" />
                                                <span className="flex h-12 min-w-14 items-center justify-center rounded-full border border-ink/15 px-5 text-base font-semibold peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand">{item.name}</span>
                                            </label>
                                        ))}
                                    </div>
                                </fieldset>
                            )}

                            <div className="mt-7"><Price product={product} locale={locale} large /><PriceNote locale={locale} /></div>

                            <div ref={buyRow} className="mt-5 flex flex-col gap-3 sm:flex-row">
                                {!digital && !soldOut && variants.length === 0 && (
                                    <div role="group" aria-label={page.quantity} className="flex h-14 shrink-0 items-center justify-between rounded-full border border-ink/15 px-1">
                                        <button type="button" onClick={() => setQty((value) => Math.max(1, value - 1))} disabled={qty === 1} aria-label={page.less} className="flex size-12 cursor-pointer items-center justify-center rounded-full hover:bg-paper disabled:cursor-default disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-brand"><Minus size={20} aria-hidden /></button>
                                        <span aria-live="polite" className="w-9 text-center text-lg font-semibold tabular-nums">{qty}</span>
                                        <button type="button" onClick={() => setQty((value) => value + 1)} disabled={typeof product.stock === 'number' && qty >= product.stock} aria-label={page.more} className="flex size-12 cursor-pointer items-center justify-center rounded-full hover:bg-paper disabled:cursor-default disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-brand"><Plus size={20} aria-hidden /></button>
                                    </div>
                                )}
                                {soldOut
                                    ? <button type="button" disabled className={buttonClass('primary', 'font-semibold! pointer-events-none min-h-14 flex-1 px-9 text-[17px] opacity-45')}>{copy.soldOut}</button>
                                    : <AddButton label={copy.add} title={title} locale={locale} className="min-h-14 flex-1 px-9 text-[17px]" onClick={add} />}
                            </div>

                            <PaymentMethods className="mt-5" label={copy.payWith} methods={['mbway', 'multibanco', 'pix', 'visa', 'mastercard']} />

                            <ul className="mt-6 space-y-2.5 border-t border-ink/10 pt-6 text-[17px]">
                                {digital ? (
                                    <li className="flex items-start gap-3 font-semibold"><Globe size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" />{page.everywhere}</li>
                                ) : !soldOut && (
                                    <li className="flex items-start gap-3 font-semibold"><Check size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" /><span className="flex flex-wrap items-center gap-x-5 gap-y-1.5">{copy.inStock}<Countries names={copy.countries} /></span></li>
                                )}
                                {(digital ? page.digitalFacts : page.printedFacts).map((fact) => (
                                    <li key={fact} className="flex items-start gap-3"><Check size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" />{fact}</li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            <Section tone="paper" labelledBy="book-about">
                <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
                    <div>
                        <h2 id="book-about" className={H2_CLASS}>{page.about}</h2>
                        <div className="mt-6 space-y-4 text-lg leading-relaxed text-pretty">{(spanish && work?.edition === 'es' ? spanishDiaryDescription : spanish && text ? text.text : product.description).split(/\n\s*\n/).map((paragraph) => <p key={paragraph} className="whitespace-pre-line">{paragraph}</p>)}</div>
                        {work && (
                            <>
                                <h3 className="mt-10 text-xl font-semibold tracking-[-0.02em]">{page.inside}</h3>
                                <ul className="mt-4 space-y-3 text-[17px]">
                                    {copy.inside[work.key].map((item) => <li key={item} className="flex items-start gap-3"><Check size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" />{item}</li>)}
                                </ul>
                            </>
                        )}
                    </div>
                    {details.length > 0 && (
                        <div>
                            <h3 className="text-xl font-semibold tracking-[-0.02em] lg:mt-3">{page.details}</h3>
                            <dl className="mt-5 border-t border-ink/10">
                                {details.map(([label, value]) => (
                                    <div key={String(label)} className="flex justify-between gap-8 border-b border-ink/10 py-4 text-[17px]"><dt className="text-muted">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>
                                ))}
                            </dl>
                        </div>
                    )}
                </div>
            </Section>

            {related.length > 0 && (
                <Section labelledBy="book-others">
                    <h2 id="book-others" className={`mb-10 md:mb-14 ${H2_CLASS}`}>{page.others}</h2>
                    <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 sm:gap-y-14 lg:grid-cols-3">
                        {related.map((item) => <BookCard key={item.product.id} product={item.product} title={copy.works[item.key]?.title ?? item.product.name} text={item.key === 'livro' ? '' : copy.works[item.key]?.text ?? ''} meta={cardMeta(item.product)} locale={locale} onAdd={onAdd} onOpen={onOpen} hrefFor={hrefFor} />)}
                    </ul>
                </Section>
            )}

            <Section tone="paper" labelledBy="book-pay">
                <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-20">
                    <h2 id="book-pay" className={H2_CLASS}>{copy.payTitle}</h2>
                    <dl className="border-t border-ink/10">
                        <Row title={(digital ? page.access : page.delivery)[0]}>{(digital ? page.access : page.delivery)[1]}</Row>
                        <Row title={copy.rows.portugal[0]} icon={<Flag country="pt" />}>{copy.rows.portugal[1]}</Row>
                        <Row title={copy.rows.brazil[0]} icon={<Flag country="br" />}>{copy.rows.brazil[1]}</Row>
                        {digital && <Row title={copy.rows.elsewhere[0]}>{copy.rows.elsewhere[1]}</Row>}
                        <Row title={copy.rows.returns[0]}>{digital ? page.digitalReturns[1] : copy.rows.returns[1]} <Link href={isEn ? '/en/store/return-policy' : '/loja/politica-devolucao'} className={LINK}>{copy.returnsLink}</Link></Row>
                        <Row title={copy.rows.help[0]}>{copy.rows.help[1]} <a href="https://wa.me/351915206815" target="_blank" rel="noopener noreferrer" className={`${LINK} whitespace-nowrap`}>{copy.helpLink}</a></Row>
                    </dl>
                </div>
            </Section>

            {/* No telemóvel, o botão de compra acompanha a página quando o principal sai do ecrã. */}
            {!soldOut && (
                <div inert={buyVisible} className={`fixed inset-x-0 bottom-0 z-[95] border-t border-ink/10 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 transition-transform duration-300 lg:hidden ${buyVisible ? 'translate-y-full' : ''}`}>
                    <div className="mx-auto flex max-w-[40rem] items-center justify-between gap-4">
                        <Price product={product} locale={locale} />
                        <AddButton label={copy.add} title={title} locale={locale} className="min-h-13 px-6 text-base" onClick={add} />
                    </div>
                </div>
            )}
        </main>
    );
}
