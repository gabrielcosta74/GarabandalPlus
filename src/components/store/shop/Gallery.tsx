'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, X, ZoomIn } from 'lucide-react';
import type { Product } from '../../../app/loja-online/data';
import type { AppLocale } from '../../../lib/locale-routing';
import { COPY, spanishShelf } from './content';
import { Cover } from './parts';

const ROUND = 'flex size-12 cursor-pointer items-center justify-center rounded-full bg-white text-ink shadow-[0_2px_12px_rgba(15,27,51,0.18)] transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

/** Capa e páginas do interior. As páginas ampliam, para se poderem ler. */
export default function Gallery({ product, title, samples, locale }: { product: Product; title: string; samples: string[]; locale: AppLocale }) {
    const copy = (useSiteLocale().locale === 'es' ? spanishShelf : COPY[locale === 'en' ? 'en' : 'pt']).page;
    const [index, setIndex] = useState(0);
    const dialog = useRef<HTMLDialogElement>(null);
    const last = samples.length;
    const label = (at: number) => (at === 0 ? copy.cover : `${copy.sample} ${at}`);
    const step = (by: number) => setIndex((at) => (at + by + last + 1) % (last + 1));

    return (
        <div>
            <div className={`relative aspect-[4/5] overflow-hidden rounded-3xl bg-paper sm:aspect-[5/4] lg:aspect-auto ${last ? 'lg:h-[clamp(24rem,calc(100vh-26rem),36rem)]' : 'lg:h-[clamp(26rem,calc(100vh-17rem),38rem)]'}`}>
                {index === 0 ? (
                    <div className="absolute inset-4 sm:inset-6"><Cover product={product} sizes="(min-width: 1024px) 600px, 100vw" priority alt={title} /></div>
                ) : (
                    <Image key={samples[index - 1]} src={samples[index - 1]} alt={`${title}, ${copy.sampleAlt} ${index}`} fill sizes="(min-width: 1024px) 600px, 100vw" decoding="sync" className="object-contain p-6 drop-shadow-[0_6px_16px_rgba(15,27,51,0.18)] sm:p-8" />
                )}
                <button type="button" onClick={() => dialog.current?.showModal()} className="absolute bottom-4 right-4 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-[15px] font-semibold text-ink shadow-[0_2px_12px_rgba(15,27,51,0.14)] hover:bg-ink hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                    <ZoomIn size={18} aria-hidden />{copy.enlarge}
                </button>
            </div>

            {last > 0 && (
                <>
                <p id="book-samples" className="mb-2.5 mt-5 text-[15px] font-semibold">{copy.samples}</p>
                <div role="group" aria-labelledby="book-samples" className="grid grid-cols-5 gap-2.5 sm:gap-3">
                    {[null, ...samples].map((src, at) => (
                        <button key={src ?? 'capa'} type="button" onClick={() => setIndex(at)} aria-label={label(at)} aria-pressed={index === at} className={`relative aspect-[4/5] cursor-pointer overflow-hidden rounded-xl bg-paper transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${index === at ? 'shadow-[inset_0_0_0_2px_var(--color-brand,#3563e9)]' : 'hover:shadow-[inset_0_0_0_2px_rgba(15,27,51,0.2)]'}`}>
                            {src ? <Image src={src} alt="" fill sizes="120px" className="object-contain p-2" /> : <span className="absolute inset-1"><Cover product={product} sizes="120px" /></span>}
                        </button>
                    ))}
                </div>
                </>
            )}

            <dialog
                ref={dialog}
                aria-label={title}
                onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
                onKeyDown={(event) => { if (last && event.key === 'ArrowRight') step(1); if (last && event.key === 'ArrowLeft') step(-1); }}
                className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink/90 p-0 backdrop:bg-transparent"
            >
                <div className="pointer-events-none flex h-full flex-col items-center gap-4 p-4 sm:p-6">
                    <button type="button" autoFocus onClick={() => dialog.current?.close()} aria-label={copy.close} className={`${ROUND} pointer-events-auto shrink-0 self-end`}><X size={22} aria-hidden /></button>
                    <div className="pointer-events-auto min-h-0 w-full max-w-[52rem] flex-1 overflow-auto rounded-xl bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element -- tamanho original, para se ler */}
                        <img src={index === 0 ? product.image : samples[index - 1]} alt={label(index)} className="mx-auto h-auto w-full" />
                    </div>
                    {last > 0 && (
                        <div className="pointer-events-auto flex shrink-0 items-center gap-5 text-white">
                            <button type="button" onClick={() => step(-1)} aria-label={copy.previous} className={ROUND}><ChevronLeft size={24} aria-hidden /></button>
                            <p aria-live="polite" className="min-w-14 text-center text-[17px] font-semibold tabular-nums">{index + 1} / {last + 1}</p>
                            <button type="button" onClick={() => step(1)} aria-label={copy.next} className={ROUND}><ChevronRight size={24} aria-hidden /></button>
                        </div>
                    )}
                </div>
            </dialog>
        </div>
    );
}
