'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import flow from '../flow/flow.module.css';
import { THANKS_COPY } from './copy';
import styles from './thanks.module.css';

export type ThanksState = 'checking' | 'paid' | 'pending' | 'failed' | 'unknown';

/** A casa, com o sinal de confirmação que se desenha por cima. */
export function ThanksPhoto({ state }: { state: ThanksState }) {
    return (
        <div className={styles.photo}>
            <div className={styles.frame}>
                <Image src="/images/casaantes2.webp" alt="" fill sizes="(min-width: 640px) 464px, 100vw" className="object-cover object-[50%_36%]" />
            </div>
            <svg viewBox="0 0 80 80" className={styles.badge} data-state={state} aria-hidden>
                <circle cx="40" cy="40" r="30" className={styles.halo} />
                <circle cx="40" cy="40" r="40" fill="#fff" />
                <circle cx="40" cy="40" r="30" className={styles.track} />
                <circle cx="40" cy="40" r="32" className={styles.disc} />
                <circle cx="40" cy="40" r="30" pathLength="100" className={styles.ring} />
                {state === 'paid' && <path d="M27.5 41l8.5 8.5 17-18.5" pathLength="100" className={styles.tick} />}
                {(state === 'pending' || state === 'unknown') && <path d="M40 26v15l9 6" className={styles.sign} />}
                {state === 'failed' && <path d="M40 26v17M40 53v.5" className={styles.sign} />}
            </svg>
        </div>
    );
}

/** Um só modal para tudo o que vem depois de pagar: confirma, agradece e diz o que se segue. */
export default function ThanksDialog({ isEn, open, state, title, text, amount, per, rows = [], primary, secondary, onClose }: {
    isEn: boolean;
    open: boolean;
    state: ThanksState;
    title: string;
    text: string;
    amount?: string | null;
    per?: string;
    rows?: { label: string; value: string }[];
    primary?: { label: string; onClick: () => void };
    secondary?: { label: string; onClick: () => void };
    onClose: () => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const paid = state === 'paid';

    useEffect(() => {
        const element = dialog.current;
        if (!element || !open) return;
        element.showModal();
        const { body } = document;
        const overflow = body.style.overflow;
        body.style.overflow = 'hidden';
        return () => {
            body.style.overflow = overflow;
            element.close();
        };
    }, [open]);

    return (
        <dialog
            ref={dialog}
            aria-labelledby="thanks-title"
            className={`${styles.dialog} home-page text-ink`}
            onCancel={(event) => { event.preventDefault(); if (state !== 'checking') onClose(); }}
            onMouseDown={(event) => { if (event.target === event.currentTarget && state !== 'checking') onClose(); }}
        >
            <div className={styles.sheet}>
                {state !== 'checking' && (
                    <button type="button" aria-label={(isEn ? THANKS_COPY.en : THANKS_COPY.pt).close} onClick={onClose} className={styles.close}>
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                )}
                <ThanksPhoto state={state} />
                <div className="px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-4 text-center sm:px-10 sm:pb-9">
                    <div key={state} role="status" className={styles.words}>
                        <h2 id="thanks-title" className="text-[2rem] font-semibold leading-[1.08] tracking-[-0.035em] text-balance">{title}</h2>
                        <p className="mx-auto mt-3 max-w-[23rem] text-[17px] leading-relaxed text-muted text-pretty">{text}</p>
                    </div>

                    {/* Abre devagar quando o pagamento é confirmado, sem saltos. */}
                    <div className={styles.fold} data-open={state !== 'checking'}>
                        <div className="min-h-0 overflow-hidden">
                            {paid && amount && (
                                <p className={`${styles.reveal} pt-6 tabular-nums`}>
                                    <span className="text-[3.25rem] font-semibold leading-none tracking-[-0.045em]">{amount}</span>
                                    {per && <span className="ml-2 text-xl text-muted">{per}</span>}
                                </p>
                            )}
                            {paid && rows.length > 0 && (
                                <dl className={`${styles.reveal} mt-6 border-t border-line text-left`}>
                                    {rows.map((row) => (
                                        <div key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-0.5 border-b border-line py-3.5">
                                            <dt className="text-[15px] text-muted">{row.label}</dt>
                                            <dd className="min-w-0 text-base font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{row.value}</dd>
                                        </div>
                                    ))}
                                </dl>
                            )}
                            {/* A folga deixa ver o contorno do botão com foco. */}
                            <div className={`${styles.reveal} space-y-2 px-1 pb-1 pt-6`}>
                                {primary && (
                                    <button type="button" onClick={primary.onClick} className={flow.primary}>
                                        <span className="text-lg font-semibold tracking-[-0.015em]">{primary.label}</span>
                                    </button>
                                )}
                                {secondary && (
                                    <button type="button" onClick={secondary.onClick} className={`${flow.link} w-full`}>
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
