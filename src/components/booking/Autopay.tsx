"use client";

import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Check, Loader2, Lock } from 'lucide-react';
import { BankCard } from '../donations/flow/BankCard';
import BookingSheet from './BookingSheet';
import s from './autopay.module.css';
import base from './booking.module.css';
import sheet from './sheet.module.css';

/** `suffix` a `null` se a Reduniq não disser os últimos 4 algarismos. */
export type SavedCard = { brand: string | null; suffix: string | null; expires: string | null };

/**
 * Prestações automáticas no cartão. Só aparecem quando o servidor devolve
 * `autopay` na inscrição (`autopayView`): ver docs/PRESTACOES_AUTOMATICAS.md.
 */
export type Autopay =
    | { status: 'available' }
    /** Pedido para desligar feito; a Reduniq ainda não confirmou. */
    | { status: 'stopping' }
    | {
        status: 'active' | 'failed';
        card: SavedCard;
        /** O cartão caduca antes da última prestação. */
        cardExpiresEarly?: boolean;
        /** Há um «Pagar já» à espera de resposta da Reduniq. */
        confirming?: boolean;
        /** Dia e valor da próxima cobrança, já com a taxa. Na falha, os da cobrança recusada.
         *  `null` quando um comprovativo em análise já cobre o que falta. */
        next: { date: string; amount: number } | null;
    };

export const cardName = (card: SavedCard, isEn: boolean) =>
    [card.brand || (isEn ? 'Card' : 'Cartão'), card.suffix && `•••• ${card.suffix}`].filter(Boolean).join(' ');

export type Upcoming = { key: string; day: string; amount: number };

export function AutopayChoice({ isEn, on, onChange, upcoming, formatPrice }: {
    isEn: boolean;
    on: boolean;
    onChange: (on: boolean) => void;
    upcoming: Upcoming[];
    formatPrice: (value: number) => string;
}) {
    const still = useReducedMotion();
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const one = upcoming.length === 1;
    return (
        <div className={s.choice}>
            <label>
                <input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked)} />
                <i aria-hidden="true"><Check size={16} strokeWidth={3.5} /></i>
                <span>
                    <b>{t('Guardar cartão', 'Save my card')}</b>
                    <small>{one
                        ? t('A última prestação é paga sozinha, na data certa.', 'The last installment is paid automatically, on time.')
                        : t(`As outras ${upcoming.length} prestações são pagas sozinhas, nas datas certas.`, `The other ${upcoming.length} installments are paid automatically, on time.`)}</small>
                </span>
            </label>
            <AnimatePresence initial={false}>
                {on && (
                    <motion.div
                        style={{ overflow: 'hidden' }}
                        initial={still ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: still ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <ul className={s.dates}>
                            {upcoming.map((item) => <li key={item.key}><span>{item.day}</span><b>{formatPrice(item.amount)}</b></li>)}
                        </ul>
                        <p className={s.terms}>{t(
                            'Os valores já incluem a taxa. Depois da última prestação, para sozinho. Podes desligar aqui quando quiseres.',
                            'Amounts include the fee. It stops by itself after the last installment. You can turn it off here at any time.',
                        )}</p>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export function AutopayStatus({ isEn, autopay, nextDay, left, formatPrice, onAction, onPayNow, paying }: {
    isEn: boolean;
    autopay: Extract<Autopay, { status: 'active' | 'failed' }>;
    nextDay: string | null;
    /** Quantas prestações faltam, com a próxima. */
    left: number;
    formatPrice: (value: number) => string;
    onAction: (action: 'change_card' | 'stop') => Promise<void>;
    onPayNow: () => void;
    paying: boolean;
}) {
    const [asking, setAsking] = useState<'change_card' | 'stop' | null>(null);
    const [busy, setBusy] = useState<'change_card' | 'stop' | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const failed = autopay.status === 'failed';
    const card = cardName(autopay.card, isEn);
    const { next, confirming } = autopay;

    const run = async (action: 'change_card' | 'stop') => {
        setBusy(action);
        setProblem(null);
        try {
            await onAction(action);
            setAsking(null);
        } catch (error) {
            setProblem(error instanceof Error ? error.message : t('Não foi possível. Tenta outra vez.', 'That did not work. Please try again.'));
        } finally {
            setBusy(null);
        }
    };

    return (
        <section className={`${base.pay} ${s.status}`} aria-labelledby="autopay-title">
            {failed ? (
                <>
                    <span className={s.warn}><AlertCircle size={26} /></span>
                    <h2 id="autopay-title">{t('O cartão foi recusado', 'Your card was declined')}</h2>
                    <p>{t(`A prestação de ${nextDay} não foi cobrada.`, `The installment due on ${nextDay} was not charged.`)}</p>
                </>
            ) : (
                <>
                    <h2 id="autopay-title">{t('Próxima prestação', 'Next installment')}</h2>
                    <p>{confirming
                        ? t('Estamos a confirmar o teu pagamento. Não pagues outra vez.', 'We are confirming your payment. Please do not pay again.')
                        : next
                            ? t(`Sai do teu cartão a ${nextDay}`, `Charged to your card on ${nextDay}`)
                            : t('À espera que o teu comprovativo seja confirmado. O cartão não é cobrado.', 'Waiting for your receipt to be confirmed. Your card will not be charged.')}</p>
                </>
            )}
            {next && <strong className={base.amount} data-long="true">{formatPrice(next.amount)}</strong>}

            <div className={s.saved}>
                <BankCard className={s.art} />
                <div>
                    <b>{card}</b>
                    <span>{autopay.card.expires ? `${t('Validade', 'Expires')} ${autopay.card.expires}` : t('Cartão guardado', 'Saved card')}</span>
                </div>
                <button type="button" className={base.link} onClick={() => (failed ? run('change_card') : setAsking('change_card'))} disabled={busy !== null || confirming || !next}>
                    {busy === 'change_card' ? <Loader2 size={18} className={base.spin} /> : t('Trocar', 'Change')}
                </button>
            </div>
            {autopay.cardExpiresEarly && (
                <p className={s.expires}><AlertCircle size={18} />{t(
                    'Este cartão caduca antes da última prestação. Quando receberes o novo, troca-o aqui.',
                    'This card expires before your last installment. When you get the new one, change it here.',
                )}</p>
            )}
            <p className={s.private}><Lock size={15} />{t('O cartão está guardado na Reduniq. Nós só vemos os últimos 4 algarismos.', 'Your card is stored by Reduniq. We only see the last 4 digits.')}</p>
            {!failed && next && <p className={s.private}>{left > 1
                ? t(`Faltam ${left} prestações. Depois da última, para sozinho.`, `${left} installments left. It stops by itself after the last one.`)
                : t('É a última prestação. Depois, para sozinho.', 'This is the last installment. It then stops by itself.')}</p>}
            {problem && !asking && <p role="alert" className={sheet.problem}>{problem}</p>}

            <div className={s.actions}>
                {failed && (
                    <button type="button" className={base.solid} onClick={() => run('change_card')} disabled={busy !== null}>{t('Usar outro cartão', 'Use another card')}</button>
                )}
                {!paying && !confirming && next && (
                    <button type="button" className={base.soft} onClick={onPayNow}>{failed ? t('Pagar de outra forma', 'Pay another way') : t('Pagar já', 'Pay now')}</button>
                )}
                <button type="button" className={base.link} onClick={() => setAsking('stop')}>{t('Desligar o pagamento automático', 'Turn off automatic payment')}</button>
            </div>

            <BookingSheet
                open={asking === 'stop'}
                onClose={() => setAsking(null)}
                isEn={isEn}
                title={t('Desligar o pagamento automático?', 'Turn off automatic payment?')}
                foot={(
                    <div className={s.confirm}>
                        <button type="button" className={sheet.solid} onClick={() => run('stop')} disabled={busy !== null}>
                            {busy === 'stop' && <Loader2 size={19} className="animate-spin" />}{t('Desligar', 'Turn off')}
                        </button>
                        <button type="button" className={sheet.small} onClick={() => setAsking(null)}>{t('Manter ligado', 'Keep it on')}</button>
                    </div>
                )}
            >
                <p>{t(
                    'O teu cartão é apagado e as prestações deixam de sair sozinhas. As datas e os valores do teu plano ficam iguais e passas a pagar aqui.',
                    'Your card is deleted and installments are no longer charged automatically. Your plan keeps the same dates and amounts, and you pay here.',
                )}</p>
                {problem && <p role="alert" className={sheet.problem}>{problem}</p>}
            </BookingSheet>
            <BookingSheet
                open={asking === 'change_card'}
                onClose={() => setAsking(null)}
                isEn={isEn}
                title={t('Trocar de cartão', 'Change your card')}
                foot={(
                    <div className={s.confirm}>
                        <button type="button" className={sheet.solid} onClick={() => run('change_card')} disabled={busy !== null}>
                            {busy === 'change_card' && <Loader2 size={19} className="animate-spin" />}{next && t(`Pagar ${formatPrice(next.amount)}`, `Pay ${formatPrice(next.amount)}`)}
                        </button>
                        <button type="button" className={sheet.small} onClick={() => setAsking(null)}>{t('Manter este cartão', 'Keep this card')}</button>
                    </div>
                )}
            >
                <p>{t(
                    'Para guardar outro cartão, pagas já com ele a próxima prestação. O cartão antigo é apagado e não volta a ser cobrado.',
                    'To save another card, you pay your next installment with it now. The old card is deleted and will not be charged again.',
                )}</p>
                {problem && <p role="alert" className={sheet.problem}>{problem}</p>}
            </BookingSheet>
        </section>
    );
}
