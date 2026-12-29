"use client";

import { useLayoutEffect, useRef, useState } from 'react';
import { motion, MotionConfig, useReducedMotion } from 'framer-motion';
import { PilgrimPasses, type PassesProps } from './PilgrimPassPanel';
import base from './booking.module.css';
import s from './pass.module.css';

const SETTLE = { type: 'spring', duration: 0.75, bounce: 0.14 } as const;

/**
 * O momento em que fica tudo pago: o anel fecha a parte que faltava, vira visto
 * e dá lugar ao passe. Um toque salta logo para o passe.
 */
export default function PaidCelebration({ from, daysLeft, invoice, onClose, ...passes }: PassesProps & {
    /** A parte que já estava paga antes deste pagamento, de 0 a 1. */
    from: number;
    daysLeft: number | null;
    invoice: string | null;
    onClose: () => void;
}) {
    const t = (pt: string, en: string) => (passes.isEn ? en : pt);
    const still = useReducedMotion();
    const [showPass, setShowPass] = useState(Boolean(still));
    const dialog = useRef<HTMLDialogElement>(null);

    // Antes de pintar, para a página não aparecer entre o branco e a animação.
    useLayoutEffect(() => {
        const element = dialog.current;
        if (element && !element.open) {
            element.showModal();
            element.focus();
        }
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const timer = setTimeout(() => setShowPass(true), 2300);
        return () => {
            clearTimeout(timer);
            document.body.style.overflow = previous;
        };
    }, []);

    const leave = () => {
        const fade = dialog.current?.animate({ opacity: 0 }, { duration: 220, easing: 'ease-out', fill: 'forwards' });
        if (fade) fade.onfinish = onClose;
        else onClose();
    };

    return (
        <dialog
            ref={dialog}
            tabIndex={-1}
            className={s.stage}
            aria-labelledby="paid-title"
            onCancel={(event) => { event.preventDefault(); leave(); }}
            onClose={onClose}
            onClick={() => setShowPass(true)}
        >
            <MotionConfig reducedMotion="user" transition={SETTLE}>
                <div className={s.inner}>
                    <motion.div layout className={s.mark} data-small={showPass || undefined} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                        <svg viewBox="0 0 100 100" aria-hidden="true">
                            {!still && (
                                <motion.circle cx="50" cy="50" r="46" className={s.wave}
                                    initial={{ scale: 1, opacity: 0 }} animate={{ scale: 1.5, opacity: [0, 0.3, 0] }}
                                    transition={{ delay: 1.15, duration: 1, ease: 'easeOut' }} />
                            )}
                            <circle cx="50" cy="50" r="46" className={s.rail} />
                            <motion.circle cx="50" cy="50" r="46" className={s.ring}
                                initial={still ? false : { pathLength: from }} animate={{ pathLength: 1 }}
                                transition={{ delay: 0.3, duration: 0.85, ease: [0.65, 0, 0.35, 1] }} />
                            <motion.circle cx="50" cy="50" r="48" className={s.disc}
                                initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                                transition={{ delay: 1.1, type: 'spring', duration: 0.5, bounce: 0.3, opacity: { delay: 1.1, duration: 0.15 } }} />
                            <motion.path d="M31 51.5 44.5 65 70 37.5" className={s.check}
                                initial={still ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
                                transition={{ delay: 1.22, duration: 0.35, ease: 'easeOut', opacity: { delay: 1.22, duration: 0.01 } }} />
                        </svg>
                    </motion.div>
                    <motion.div layout="position" className={s.words}>
                        <motion.h2 id="paid-title" initial={still ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SETTLE, delay: 1.25 }}>
                            {t('Está tudo pago', 'All paid')}
                        </motion.h2>
                        <motion.p initial={still ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SETTLE, delay: 1.35 }}>
                            {daysLeft !== null && daysLeft > 1
                                ? t(`Faltam ${daysLeft} dias para a peregrinação.`, `${daysLeft} days to go until the pilgrimage.`)
                                : daysLeft === 1
                                    ? t('A peregrinação é já amanhã.', 'The pilgrimage is tomorrow.')
                                    : t('Boa peregrinação!', 'Have a blessed pilgrimage!')}
                        </motion.p>
                    </motion.div>
                    {showPass && (
                        <>
                            <motion.div
                                className={s.rise}
                                initial={still ? { opacity: 0 } : { y: 360, rotateX: -28, scale: 0.94, opacity: 0 }}
                                animate={{ y: 0, rotateX: 0, scale: 1, opacity: 1 }}
                                transition={{ type: 'spring', duration: 0.95, bounce: 0.18, opacity: { duration: 0.25 } }}
                            >
                                <PilgrimPasses {...passes} reveal={!still} />
                            </motion.div>
                            <motion.div className={s.leave} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: still ? 0 : 0.9, duration: 0.35 }}>
                                <button type="button" className={base.solid} onClick={leave}>{t('Continuar', 'Continue')}</button>
                                {invoice && <p>{invoice}</p>}
                            </motion.div>
                        </>
                    )}
                </div>
            </MotionConfig>
        </dialog>
    );
}
