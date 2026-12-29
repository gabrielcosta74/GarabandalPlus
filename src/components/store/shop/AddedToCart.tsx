'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, X } from 'lucide-react';
import type { Product } from '../../../app/loja-online/data';
import type { AppLocale } from '../../../lib/locale-routing';
import { buttonClass } from '../../home/ui';
import { COPY, spanishShelf } from './content';
import { Cover } from './parts';

/** Confirmação depois de adicionar: entra depois da animação do botão, não tapa a página nem prende quem está a ver. */
export default function AddedToCart({ product, title, cartCount, checkoutHref, locale, onClose }: { product: Product | null; title: string; cartCount: number; checkoutHref: string; locale: AppLocale; onClose: () => void }) {
    const spanish = useSiteLocale().locale === 'es';
    const copy = (spanish ? spanishShelf : COPY[locale === 'en' ? 'en' : 'pt']).page;

    // Guarda o livro para a janela poder sair com o conteúdo ainda lá dentro.
    const [shown, setShown] = useState<{ product: Product; title: string } | null>(null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!product) {
            setOpen(false);
            return;
        }
        setShown({ product, title });
        // Primeiro o botão acaba de responder; a janela entra a seguir.
        const timer = window.setTimeout(() => setOpen(true), 800);
        return () => window.clearTimeout(timer);
    }, [product, title]);

    useEffect(() => {
        if (!product) return;
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [product, onClose]);

    return (
        <div aria-live="polite" className="home-page">
            <div
                inert={!open}
                onTransitionEnd={(event) => { if (event.target === event.currentTarget && !open && !product) setShown(null); }}
                className={`fixed inset-x-0 bottom-0 z-[200] rounded-t-3xl bg-white text-ink shadow-[0_-16px_50px_-12px_rgba(15,27,51,0.35)] transition-[translate,opacity,visibility] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-24 sm:w-[25rem] sm:rounded-3xl sm:shadow-[0_24px_60px_-16px_rgba(15,27,51,0.4)] ${open ? 'duration-[600ms]' : 'invisible translate-y-full opacity-0 duration-300 sm:-translate-y-5'}`}
            >
                {shown && (
                    <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
                        <div className="flex items-start justify-between gap-4">
                            <p className="flex items-center gap-2.5 text-[17px] font-semibold"><span className="flex size-7 items-center justify-center rounded-full bg-brand text-white"><Check size={17} strokeWidth={2.6} aria-hidden /></span>{copy.addedTitle}</p>
                            <button type="button" onClick={onClose} aria-label={copy.close} className="-mr-2 -mt-2 flex size-11 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"><X size={20} aria-hidden /></button>
                        </div>
                        <div className="mt-4 flex items-center gap-4">
                            <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-paper"><Cover product={shown.product} sizes="64px" /></div>
                            <div className="min-w-0">
                                <p className="font-semibold leading-snug text-balance">{shown.title}</p>
                                <p className="mt-1 text-[15px] text-muted">{copy.addedCount(cartCount)}</p>
                            </div>
                        </div>
                        <div className="mt-5 grid gap-2.5">
                            <Link href={spanish ? '/es/tienda/checkout' : checkoutHref} className={buttonClass('primary', 'min-h-14 text-[17px]')}>{copy.checkout}</Link>
                            <button type="button" onClick={onClose} className={buttonClass('secondary', 'font-semibold! cursor-pointer')}>{copy.keep}</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
