'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import styles from './monthlyCard.module.css';

const COPY = {
    es: { today: 'Hoy', every: 'Cada mes', until: 'hasta que canceles', done: 'Pagado' },
    pt: { today: 'Hoje', every: 'Cada mês', until: 'até cancelar', done: 'Pago' },
    en: { today: 'Today', every: 'Every month', until: 'until you cancel', done: 'Paid' },
};

/** Quando e quanto se cobra, sem ser preciso ler um parágrafo. */
export function MonthlyTimeline({ isEn, amount, next, done = false }: {
    isEn: boolean;
    amount: string;
    /** Dia da cobrança seguinte, «2027-01-27». */
    next: string;
    /** O pagamento de hoje já foi confirmado. */
    done?: boolean;
}) {
    const spanish = useSiteLocale().locale === 'es';
    const copy = spanish ? COPY.es : isEn ? COPY.en : COPY.pt;
    const date = new Date(`${next}T12:00:00`).toLocaleDateString(spanish ? 'es-ES' : isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long' });
    return (
        <ol className={styles.timeline}>
            {[[copy.today, done ? `${amount} · ${copy.done}` : amount], [date, amount], [copy.every, copy.until]].map(([when, what], index) => (
                <li key={when} className={styles.stop} data-now={index === 0} data-done={done}>
                    <span className={styles.dot} aria-hidden>
                        {index === 0 && done && <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                    </span>
                    <span className="text-[15px] font-semibold leading-snug tracking-[-0.01em]">{when}</span>
                    <span className="text-[15px] leading-snug text-muted tabular-nums">{what}</span>
                </li>
            ))}
        </ol>
    );
}
