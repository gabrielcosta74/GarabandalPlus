'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useEffect, useRef, useState } from 'react';
import type { AppLocale } from '../../../lib/locale-routing';
import { buttonClass } from '../../home/ui';
import { COPY, spanishShelf } from './content';

const EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none';

/**
 * Botão de adicionar: o texto sobe, dá lugar a «Adicionado» e o visto desenha-se.
 * Os dois textos ocupam a mesma célula, por isso o botão nunca muda de largura.
 */
export default function AddButton({ label, title, locale, variant = 'primary', className = '', onClick }: { label: string; title: string; locale: AppLocale; variant?: 'primary' | 'secondary'; className?: string; onClick: () => void }) {
    const copy = (useSiteLocale().locale === 'es' ? spanishShelf : COPY[locale === 'en' ? 'en' : 'pt']);
    const [added, setAdded] = useState(false);
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    return (
        <button
            type="button"
            aria-label={`${copy.add}: ${title}`}
            data-added={added || undefined}
            className={buttonClass(variant, `cursor-pointer font-semibold! motion-safe:active:scale-[0.97] ${className}`)}
            onClick={() => {
                onClick();
                setAdded(true);
                window.clearTimeout(timer.current);
                timer.current = window.setTimeout(() => setAdded(false), 2200);
            }}
        >
            <span aria-hidden className="grid items-center justify-items-center overflow-hidden py-1">
                <span className={`col-start-1 row-start-1 whitespace-nowrap transition duration-[450ms] ${EASE} ${added ? '-translate-y-full opacity-0' : ''}`}>{label}</span>
                <span className={`col-start-1 row-start-1 flex items-center gap-2 whitespace-nowrap transition duration-[450ms] ${EASE} ${added ? '' : 'translate-y-full opacity-0'}`}>
                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                        <path d="M4 10.5 8.2 14.7 16 6" pathLength={1} strokeDasharray="1 2" className={`transition-[stroke-dashoffset] ${EASE} ${added ? 'delay-200 duration-500 [stroke-dashoffset:0]' : 'duration-0 delay-[450ms] [stroke-dashoffset:1.2]'}`} />
                    </svg>
                    {copy.added}
                </span>
            </span>
        </button>
    );
}
