'use client';

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import flow from '../flow/flow.module.css';
import { THANKS_COPY } from './copy';
import styles from './thanks.module.css';

export type ThanksState = 'checking' | 'paid' | 'pending' | 'failed' | 'unknown';

/** Tempo mínimo de «a confirmar»: sem isto, uma resposta rápida era só um clarão. */
const MIN_CHECKING_MS = 1600;
/** A partir daqui, a pessoa precisa de saber que é normal demorar. */
const SLOW_MS = 9000;

/** A casa às escuras enquanto se espera; ilumina-se quando o donativo chega. */
export function ThanksScene({ state }: { state: ThanksState }) {
    return (
        <div className={styles.scene} data-state={state}>
            <div className={styles.house}>
                <Image src="/images/casaantes2.webp" alt="" fill sizes="(min-width: 640px) 480px, 100vw" className="object-cover object-[50%_60%]" />
                <span className={styles.dawn} />
            </div>
            <svg viewBox="0 0 80 80" className={styles.badge} aria-hidden>
                <circle cx="40" cy="40" r="36" className={styles.halo} />
                <circle cx="40" cy="40" r="36" className={styles.halo} />
                <circle cx="40" cy="40" r="38" className={styles.base} />
                <circle cx="40" cy="40" r="36" className={styles.track} />
                <circle cx="40" cy="40" r="38" className={styles.disc} />
                <circle cx="40" cy="40" r="36" pathLength="100" className={styles.ring} />
                {state === 'paid' && <path d="M26 41.5l9.5 9.5 19-21" pathLength="100" className={styles.tick} />}
                {(state === 'pending' || state === 'unknown') && <path d="M40 25v16l10 6" className={styles.sign} />}
                {state === 'failed' && <path d="M40 25v18M40 54v.5" className={styles.sign} />}
            </svg>
        </div>
    );
}

/** Um só ecrã para tudo o que vem depois de pagar: confirma, agradece e diz o que se segue. */
export default function ThanksDialog({ isEn, open, state, title, text, amount, per, aside, details, note, primary, secondary, onClose }: {
    isEn: boolean;
    open: boolean;
    state: ThanksState;
    title: string;
    text: string;
    amount?: string | null;
    per?: string;
    /** À direita do valor: a data, ou o cartão que ficou guardado. */
    aside?: ReactNode;
    details?: ReactNode;
    note?: string;
    primary?: { label: string; onClick: () => void; disabled?: boolean };
    secondary?: { label: string; onClick: () => void; disabled?: boolean };
    onClose: () => void;
}) {
    const spanish = useSiteLocale().locale === 'es';
    const copy = spanish ? THANKS_COPY.es : isEn ? THANKS_COPY.en : THANKS_COPY.pt;
    const dialog = useRef<HTMLDialogElement>(null);
    const since = useRef(0);
    const [shown, setShown] = useState<ThanksState>('checking');
    const [slow, setSlow] = useState(false);

    useEffect(() => {
        const element = dialog.current;
        if (!element || !open) return;
        since.current = Date.now();
        setShown('checking');
        element.showModal();
        const { body } = document;
        const overflow = body.style.overflow;
        body.style.overflow = 'hidden';
        return () => {
            body.style.overflow = overflow;
            element.close();
        };
    }, [open]);

    // «A confirmar» aparece logo; a resposta espera até a animação se perceber.
    useEffect(() => {
        if (!open) return;
        if (state === 'checking') {
            since.current = Date.now();
            setShown('checking');
            setSlow(false);
            const timer = setTimeout(() => setSlow(true), SLOW_MS);
            return () => clearTimeout(timer);
        }
        const timer = setTimeout(() => setShown(state), Math.max(0, since.current + MIN_CHECKING_MS - Date.now()));
        return () => clearTimeout(timer);
    }, [open, state]);

    const checking = shown === 'checking';
    const paid = shown === 'paid';
    const close = () => { if (!checking) onClose(); };

    return (
        <dialog
            ref={dialog}
            aria-labelledby="thanks-title"
            className={`${styles.dialog} home-page`}
            onCancel={(event) => { event.preventDefault(); close(); }}
            onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}
        >
            <div className={styles.sheet} data-state={shown}>
                {!checking && (
                    <button type="button" aria-label={copy.close} onClick={onClose} className={styles.close}>
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                )}
                <div className={styles.stage}>
                    <ThanksScene state={shown} />
                    <div role="status" className="px-6 pt-5 text-center">
                        <div key={shown} className={styles.words}>
                            <h2 id="thanks-title" className="text-[clamp(1.875rem,8.4vw,2.375rem)] font-semibold leading-[1.08] tracking-[-0.035em] text-balance">{checking ? copy.checking.title : title}</h2>
                            <p className="mx-auto mt-3 max-w-[23rem] text-[17px] leading-relaxed text-white/80 text-pretty">{checking ? (slow ? copy.checking.slow : copy.checking.text) : text}</p>
                        </div>
                    </div>
                </div>

                {/* Sobe devagar quando há resposta, sem saltos. */}
                <div className={styles.fold} data-open={!checking}>
                    <div className="min-h-0 overflow-clip">
                        <div className={`${styles.panel} text-ink`}>
                            {paid && amount && (
                                <div className={`${styles.reveal} mb-4 flex items-center justify-between gap-4`}>
                                    <p className="min-w-0 tabular-nums">
                                        <span className="whitespace-nowrap text-[2.75rem] font-semibold leading-none tracking-[-0.045em]">{amount}</span>
                                        {per && <span className="ml-2 text-lg text-muted">{per}</span>}
                                    </p>
                                    {aside}
                                </div>
                            )}
                            {paid && details && <div className={`${styles.reveal} mb-4 border-t border-line pt-4`}>{details}</div>}
                            {paid && note && <p className={`${styles.reveal} mb-4 text-[15px] leading-snug text-muted text-pretty [overflow-wrap:anywhere]`}>{note}</p>}
                            <div className={`${styles.reveal} ${styles.actions} space-y-1`}>
                                {primary && (
                                    <button type="button" disabled={primary.disabled} onClick={primary.onClick} className={flow.primary}>
                                        <span className="text-lg font-semibold tracking-[-0.015em]">{primary.label}</span>
                                    </button>
                                )}
                                {secondary && (
                                    <button type="button" disabled={secondary.disabled} onClick={secondary.onClick} className={`${flow.link} w-full`}>
                                        <span className="text-base font-semibold">{secondary.label}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </dialog>
    );
}
