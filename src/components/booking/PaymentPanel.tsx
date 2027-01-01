"use client";

import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Clock, Loader2, Lock } from 'lucide-react';
import type { PaymentMethodKey } from '../../lib/payment-method';
import { cardName, type SavedCard } from './Autopay';
import { Count } from '../admin/dashboard/Count';
import PaymentMark from '../admin/PaymentMark';
import s from './booking.module.css';

export const TRANSFER = 'bank_transfer';
export const SAVED_CARD = 'saved_card';

type Copy = { mark: PaymentMethodKey; label: [string, string, string]; next: [string, string, string] };

const METHODS: Record<string, Copy> = {
    reduniq_mbway: { mark: 'mbway', label: ['MB WAY', 'MB WAY', 'MB WAY'], next: ['A seguir confirmas no telemóvel', 'Next, you confirm on your phone', 'Después lo confirmas en el móvil'] },
    reduniq_card: { mark: 'card', label: ['Cartão', 'Card', 'Tarjeta'], next: ['A seguir escreves os dados do cartão', 'Next, you enter your card details', 'Después escribes los datos de la tarjeta'] },
    reduniq_apple_pay: { mark: 'apple_pay', label: ['Apple Pay', 'Apple Pay', 'Apple Pay'], next: ['A seguir confirmas com o Apple Pay', 'Next, you confirm with Apple Pay', 'Después lo confirmas con Apple Pay'] },
    reduniq_pix: { mark: 'pix', label: ['PIX', 'PIX', 'PIX'], next: ['A seguir recebes o código PIX', 'Next, you get your PIX code', 'Después recibes el código PIX'] },
    reduniq_multibanco: { mark: 'multibanco', label: ['Multibanco', 'Multibanco', 'Multibanco'], next: ['A seguir recebes a referência', 'Next, you get your reference', 'Después recibes la referencia'] },
    [TRANSFER]: { mark: 'transfer', label: ['Transferência', 'Transfer', 'Transferencia'], next: ['Validamos em 1 a 2 dias úteis', 'Checked within 1–2 business days', 'Lo validamos en 1 o 2 días hábiles'] },
};

export type PanelNotice = { kind: 'success' | 'info' | 'error' | 'loading'; title: string; message: string } | null;

export default function PaymentPanel({
    isEn, isEs = false, title, due, late, amount, methods, method, onMethod, transferDisabled, savedCard, automatic, cardNote,
    fee, total, formatPrice, reviewing, processing, uploading, uploaded, notice,
    invoiceName, invoiceNote, onEditInvoice, onPay, onTransfer, onReload,
}: {
    isEn: boolean;
    /** Só a quota o passa: as inscrições ainda não têm textos em espanhol. */
    isEs?: boolean;
    title: string;
    due: string | null;
    late: boolean;
    amount: ReactNode;
    methods: string[];
    method: string;
    onMethod: (id: string) => void;
    transferDisabled: boolean;
    /** O cartão já guardado na Reduniq, quando há um que se possa usar. */
    savedCard: SavedCard | null;
    /** A escolha das prestações automáticas, quando a inscrição a permite. */
    automatic: ReactNode;
    /** Uma linha em «Cartão» enquanto não está escolhido, quando guardá-lo é opcional (quota). */
    cardNote?: string;
    /** Taxa do pagamento online; `null` na transferência. */
    fee: number | null;
    total: number;
    formatPrice: (value: number) => string;
    reviewing: boolean;
    processing: boolean;
    uploading: boolean;
    uploaded: boolean;
    notice: PanelNotice;
    invoiceName: string | null;
    invoiceNote: string | null;
    onEditInvoice: () => void;
    onPay: () => void;
    onTransfer: () => void;
    onReload: () => void;
}) {
    const still = useReducedMotion();
    const t = (pt: string, en: string, es = pt) => (isEs ? es : isEn ? en : pt);
    const lang = isEs ? 2 : isEn ? 1 : 0;
    const byTransfer = method === TRANSFER;
    const chosen = METHODS[method] ?? (method === SAVED_CARD ? { next: ['Sem escrever os dados do cartão outra vez', 'No need to enter your card details again', 'Sin volver a escribir los datos de la tarjeta'] } : null);
    const busy = processing || uploading;
    const blocked = busy || (byTransfer && transferDisabled);
    const act = byTransfer ? onTransfer : onPay;
    const next = chosen && (
        <motion.span key={method} initial={still ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
            {chosen.next[lang]}
        </motion.span>
    );

    return (
        <section className={s.pay} aria-labelledby="pay-title">
            {uploaded && (
                <div className={s.done} role="status">
                    <span className={s.ok}><Check size={32} strokeWidth={3} /></span>
                    <h3>{t('Comprovativo enviado', 'Receipt sent')}</h3>
                    <p>{t('Vamos validar em breve.', 'We will check it shortly.')}</p>
                    <button type="button" className={s.soft} onClick={onReload}>{t('Entendido', 'Got it')}</button>
                </div>
            )}

            {notice && (
                <div className={s.state} data-kind={notice.kind} role="status">
                    {notice.kind === 'loading' && <Loader2 size={20} className={s.spin} />}
                    <p><b>{notice.title}</b>{notice.message}</p>
                </div>
            )}
            {reviewing && (
                <div className={s.state}>
                    <Clock size={20} />
                    <p><b>{t('Comprovativo em análise', 'Receipt under review')}</b>{t('Não precisas de o enviar outra vez.', 'You do not need to send it again.')}</p>
                </div>
            )}

            <h2 id="pay-title" className={s.for}>{title}</h2>
            {due && <p className={s.due} data-late={late} aria-live="polite">{due}</p>}
            {amount}

            <fieldset className={s.methods}>
                <legend>{t('Como queres pagar?', 'How would you like to pay?', '¿Cómo quieres pagar?')}</legend>
                {methods.map((id) => {
                    const isSaved = id === SAVED_CARD;
                    const copy = isSaved ? null : METHODS[id];
                    if (isSaved ? !savedCard : !copy) return null;
                    const on = method === id;
                    const adding = id === 'reduniq_card' && !cardNote && (Boolean(automatic) || Boolean(savedCard));
                    const label = isSaved
                        ? cardName(savedCard!, isEn)
                        : adding
                            ? (savedCard ? t('Usar outro cartão', 'Use another card') : t('Adicionar cartão', 'Add a card'))
                            : copy?.label[lang];
                    const note = isSaved
                        ? (savedCard?.expires ? `${t('Validade', 'Expires')} ${savedCard.expires}` : t('Cartão guardado', 'Saved card'))
                        : id === TRANSFER ? t('Sem taxa', 'No fee') : id === 'reduniq_card' && !on ? cardNote : null;
                    return (
                        <div key={id} className={s.option} data-on={on}>
                            <label>
                                <input
                                    type="radio"
                                    name="payment-method"
                                    checked={on}
                                    disabled={id === TRANSFER && transferDisabled}
                                    onChange={() => onMethod(id)}
                                />
                                <i className={s.radio} aria-hidden="true" />
                                <span className={s.name}>{label}{note && <small>{note}</small>}</span>
                                {id === 'reduniq_card'
                                    ? <span className={s.brands}><PaymentMark method="visa" /><PaymentMark method="mastercard" /></span>
                                    : <PaymentMark method={copy ? copy.mark : /visa/i.test(savedCard?.brand || '') ? 'visa' : /master/i.test(savedCard?.brand || '') ? 'mastercard' : 'card'} />}
                            </label>
                            <AnimatePresence initial={false}>
                                {on && id === 'reduniq_card' && automatic && (
                                    <motion.div
                                        key="save"
                                        style={{ overflow: 'hidden' }}
                                        initial={still ? false : { opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }}
                                        transition={{ duration: still ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                                    >
                                        {automatic}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    );
                })}
            </fieldset>

            {/* Fica preso ao fundo do ecrã: o total e o botão estão sempre à vista. */}
            <div className={s.checkout}>
                <p className={s.barTotal}>
                    <b><Count value={total} format={formatPrice} /></b>
                    <span>{fee != null ? t(`Inclui ${formatPrice(fee)} de taxa`, `Includes ${formatPrice(fee)} fee`, `Incluye ${formatPrice(fee)} de comisión`) : t('Sem taxa', 'No fee', 'Sin comisión')}</span>
                </p>
                <button type="button" className={s.solid} onClick={act} disabled={blocked}>
                    {busy
                        ? <><Loader2 size={20} className={s.spin} />{uploading ? t('A enviar…', 'Sending…') : t('A abrir…', 'Opening…', 'Abriendo…')}</>
                        : byTransfer
                            ? t('Ver o IBAN', 'See the IBAN')
                            : t('Pagar', 'Pay')}
                </button>
                <p className={s.safe}>{!byTransfer && <Lock size={14} />}{next}{!byTransfer && <span className={s.wideOnly}>{t('na página segura da Reduniq', 'on the secure Reduniq page', 'en la página segura de Reduniq')}</span>}</p>
            </div>

            <div className={s.invoice}>
                <p>{t('Fatura em nome de', 'Invoice to', 'Factura a nombre de')}<b>{invoiceName || t('Por preencher', 'Not filled in', 'Sin rellenar')}</b></p>
                <button type="button" className={s.link} onClick={onEditInvoice}>{t('Alterar', 'Change', 'Cambiar')}</button>
            </div>
            {invoiceNote && <p className={s.hint} role="status">{invoiceNote}</p>}
        </section>
    );
}
