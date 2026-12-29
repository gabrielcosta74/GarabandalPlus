'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useState } from 'react';
import Link from 'next/link';
import { Check, Globe } from 'lucide-react';
import type { Product } from '../../../app/loja-online/data';
import type { AppLocale } from '../../../lib/locale-routing';
import { CONTAINER, H2_CLASS, Section } from '../../home/ui';
import { COPY, spanishShelf, spanishProductPath, arrangeProducts, EDITIONS, type Edition } from './content';
import Countries, { Flag } from './Countries';
import PaymentMethods from './PaymentMethods';
import { BookCard, BuyButton, Cover, LINK, Price, PriceNote, Row, isDigital, isSoldOut, productHref, type Actions, type HrefFor } from './parts';

/** A loja. É só apresentação: o carrinho e as estatísticas ficam em quem a usa. */
export default function StoreShelf({ products, locale, onAdd, onOpen, hrefFor: customHref }: { products: Product[]; locale: AppLocale; hrefFor?: HrefFor } & Actions) {
    const isEn = locale === 'en';
    const spanish = useSiteLocale().locale === 'es';
    const hrefFor: HrefFor = customHref ?? (spanish ? (item) => spanishProductPath(item.id) : productHref(locale));
    const copy = spanish ? spanishShelf : isEn ? COPY.en : COPY.pt;
    const [edition, setEdition] = useState<Edition>(spanish ? 'es' : isEn ? 'en' : 'pt');
    const { featured, digital, others } = arrangeProducts(products);
    const pagesOf = (product: Product) => (product.metadata?.pages ? `PDF, ${product.metadata.pages} ${copy.pages}` : 'PDF');

    return (
        <main className="home-page min-h-screen bg-white text-ink">
            <section aria-labelledby="store-title" className="bg-paper pb-14 pt-8 md:pb-20 lg:pt-28">
                <div className={CONTAINER}>
                    <h1 id="store-title" className="text-[clamp(2.5rem,1.6rem+3vw,4rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-balance">{copy.title}</h1>
                    <div className="mt-4 flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
                        <dl className="space-y-3 text-[17px] lg:text-lg">
                            {featured && (
                                <div className="flex flex-col gap-x-5 gap-y-1.5 sm:flex-row sm:items-center">
                                    <dt className="font-semibold sm:w-36">{copy.printed}</dt>
                                    <dd className="flex flex-wrap items-center gap-x-5 gap-y-1.5">{isSoldOut(featured) ? copy.soldOut : <>{copy.inStock}<Countries names={copy.countries} /></>}</dd>
                                </div>
                            )}
                            {digital.length > 0 && (
                                <div className="flex flex-col gap-x-5 gap-y-1.5 sm:flex-row sm:items-center">
                                    <dt className="font-semibold sm:w-36">{copy.digital}</dt>
                                    <dd className="flex items-center gap-2"><Globe size={20} aria-hidden className="shrink-0 text-brand" />{copy.everywhere}</dd>
                                </div>
                            )}
                        </dl>
                        <div className="shrink-0">
                            <p className="mb-3 text-[15px] font-semibold">{copy.payWith}</p>
                            <PaymentMethods label={copy.payWith} methods={['mbway', 'multibanco', 'pix', 'visa', 'mastercard']} />
                        </div>
                    </div>

                    {featured && (
                        <article className="mt-10 grid items-center gap-8 overflow-hidden rounded-3xl bg-white p-6 sm:p-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-14 lg:px-14 lg:py-10">
                            <Link href={hrefFor(featured)} onClick={() => onOpen(featured)} tabIndex={-1} aria-hidden className="relative mx-auto block aspect-[4/5] w-full max-w-[17rem] sm:max-w-sm lg:max-w-none">
                                <Cover product={featured} sizes="(min-width: 1024px) 460px, 384px" priority onWhite />
                            </Link>
                            <div>
                                <p className="text-[15px] font-semibold text-brand-700">{copy.featuredNote}</p>
                                <h2 className={`mt-3 ${H2_CLASS}`}>
                                    <Link href={hrefFor(featured)} onClick={() => onOpen(featured)} className="underline-offset-[6px] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand">{copy.works.livro.title}</Link>
                                </h2>
                                <p className="mt-5 text-lg leading-relaxed text-muted text-pretty">{copy.works.livro.text}</p>
                                <ul className="mt-6 space-y-2.5 text-[17px]">
                                    {!isSoldOut(featured) && <li className="flex items-start gap-3 font-semibold"><Check size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" /><span className="flex flex-wrap items-center gap-x-5 gap-y-1.5">{copy.inStock}<Countries names={copy.countries} /></span></li>}
                                    {copy.featuredFacts.map((fact) => (
                                        <li key={fact} className="flex items-start gap-3"><Check size={20} aria-hidden className="mt-0.5 shrink-0 text-brand" />{fact}</li>
                                    ))}
                                </ul>
                                <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-5">
                                    <div><Price product={featured} locale={locale} large /><PriceNote locale={locale} /></div>
                                    <BuyButton product={featured} locale={locale} primary onAdd={onAdd} title={copy.works.livro.title} />
                                </div>
                            </div>
                        </article>
                    )}
                </div>
            </section>

            {digital.length > 0 && (
                <Section labelledBy="store-digital">
                    <div className="mb-10 flex flex-col gap-7 md:mb-14 md:flex-row md:items-end md:justify-between md:gap-12">
                        <div className="max-w-[36rem]">
                            <h2 id="store-digital" className={H2_CLASS}>{copy.digitalTitle}</h2>
                            <p className="mt-4 text-lg leading-relaxed text-muted text-pretty">{copy.digitalText}</p>
                            <p className="mt-3 flex items-center gap-2 text-[17px] font-semibold"><Globe size={20} aria-hidden className="shrink-0 text-brand" />{copy.everywhere}</p>
                        </div>
                        <fieldset className="shrink-0">
                            <legend className="mb-2.5 text-[15px] font-semibold">{copy.language}</legend>
                            <div className="inline-flex flex-wrap rounded-3xl bg-paper p-1.5">
                                {EDITIONS.filter((value) => digital.some((work) => work.editions[value])).map((value) => (
                                    <label key={value} className="cursor-pointer">
                                        <input type="radio" name="store-edition" value={value} checked={edition === value} onChange={() => setEdition(value)} className="peer sr-only" />
                                        <span className="flex h-12 items-center rounded-full px-3 text-sm sm:px-5 sm:text-base font-semibold text-muted transition-[background-color,color,box-shadow] duration-200 peer-checked:bg-white peer-checked:text-ink peer-checked:shadow-[0_2px_8px_-2px_rgba(15,27,51,0.2)] peer-focus-visible:outline-2 peer-focus-visible:outline-brand">{copy.editions[value]}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    </div>
                    <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 sm:gap-y-14 lg:grid-cols-3">
                        {digital.map((work) => {
                            const selected = work.editions[edition] ? edition : EDITIONS.find((value) => work.editions[value]);
                            const product = selected && work.editions[selected];
                            if (!selected || !product) return null;
                            const language = product.id === '200000057' ? copy.page.bilingual : copy.editions[selected];
                            return <BookCard key={work.key} product={product} title={copy.works[work.key].title} text={copy.works[work.key].text} meta={pagesOf(product) + " · " + language} locale={locale} onAdd={onAdd} onOpen={onOpen} hrefFor={hrefFor} />;
                        })}
                    </ul>
                </Section>
            )}

            {others.length > 0 && (
                <Section labelledBy="store-more" className="pt-0 md:pt-0">
                    <h2 id="store-more" className={`mb-10 ${H2_CLASS}`}>{copy.moreTitle}</h2>
                    <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 sm:gap-y-14 lg:grid-cols-3">
                        {others.map((product) => <BookCard key={product.id} product={product} title={product.name} text="" meta={isDigital(product) ? pagesOf(product) : ''} locale={locale} onAdd={onAdd} onOpen={onOpen} hrefFor={hrefFor} />)}
                    </ul>
                </Section>
            )}

            <Section tone="paper" labelledBy="store-pay">
                <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-20">
                    <div>
                        <h2 id="store-pay" className={H2_CLASS}>{copy.payTitle}</h2>
                        <p className="mt-4 text-lg leading-relaxed text-muted text-pretty">{copy.payText}</p>
                    </div>
                    <dl className="border-t border-ink/10">
                        <Row title={copy.rows.portugal[0]} icon={<Flag country="pt" />}>{copy.rows.portugal[1]}<PaymentMethods className="mt-3" label={copy.rows.portugal[0]} methods={['mbway', 'multibanco', 'visa', 'mastercard']} /></Row>
                        <Row title={copy.rows.brazil[0]} icon={<Flag country="br" />}>{copy.rows.brazil[1]}<PaymentMethods className="mt-3" label={copy.rows.brazil[0]} methods={['pix', 'visa', 'mastercard']} /></Row>
                        <Row title={copy.rows.elsewhere[0]}>{copy.rows.elsewhere[1]}</Row>
                        <Row title={copy.rows.shipping[0]}>{copy.rows.shipping[1]}</Row>
                        <Row title={copy.rows.digital[0]}>{copy.rows.digital[1]}</Row>
                        <Row title={copy.rows.returns[0]}>{copy.rows.returns[1]} <Link href={isEn ? '/en/store/return-policy' : '/loja/politica-devolucao'} className={LINK}>{copy.returnsLink}</Link></Row>
                        <Row title={copy.rows.help[0]}>{copy.rows.help[1]} <a href="https://wa.me/351915206815" target="_blank" rel="noopener noreferrer" className={`${LINK} whitespace-nowrap`}>{copy.helpLink}</a></Row>
                    </dl>
                </div>
            </Section>
        </main>
    );
}
