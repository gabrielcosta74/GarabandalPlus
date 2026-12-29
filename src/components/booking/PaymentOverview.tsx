"use client";

import type { CSSProperties, ReactNode } from 'react';
import { Check, CircleHelp, Clock, Printer, QrCode, RefreshCw, Utensils } from 'lucide-react';
import { resolvePaymentMethod } from '../../lib/payment-method';
import { parseCivilDate } from '../../lib/utils';
import { Count } from '../admin/dashboard/Count';
import PaymentMark from '../admin/PaymentMark';
import { LocalizedPilgrimageAmount } from '../pilgrimage/PaymentCurrencyDisplay';
import s from './booking.module.css';

export type PlanStep = {
    key: string;
    label: string;
    note: string;
    amount: number;
    state: 'paid' | 'verifying' | 'late' | 'next' | 'ahead';
};

export type PaymentRecord = {
    id: string;
    amount: number;
    method: string;
    created_at?: unknown;
    reviewing: boolean;
};

const at = (index: number) => ({ '--i': index }) as CSSProperties;

export default function PaymentOverview({
    isEn, paid, total, steps, payments, formatPrice, refreshing, onRefresh, onHelp, onDietary, showPassSoon,
}: {
    isEn: boolean;
    paid: number;
    total: number;
    steps: PlanStep[];
    payments: PaymentRecord[];
    formatPrice: (value: number) => string;
    refreshing: boolean;
    onRefresh: () => void;
    onHelp: () => void;
    onDietary: () => void;
    showPassSoon: boolean;
}) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const missing = Math.max(0, total - paid);
    const day = (value: unknown) => {
        const date = parseCivilDate(typeof value === 'string' ? value : null);
        return Number.isNaN(date.getTime())
            ? ''
            : date.toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
    };

    return (
        <section aria-label={t('Estado dos pagamentos', 'Payment progress')}>
            <div className={s.paidLine}>
                <p>
                    {t('Já pagaste', 'You have paid')}
                    <strong className="text-ink"><Count value={paid} format={formatPrice} /></strong>
                </p>
                <button type="button" className={s.round} onClick={onRefresh} disabled={refreshing} aria-label={t('Atualizar pagamentos', 'Refresh payments')}>
                    <RefreshCw size={18} className={refreshing ? s.spin : undefined} />
                </button>
            </div>
            <div className={s.track} data-all={missing <= 0}><i style={{ width: `${total > 0 ? Math.min(100, (paid / total) * 100) : 0}%` }} /></div>
            <div className={s.ends}>
                <span>{missing > 0
                    ? <>{t('Faltam', 'Left')} <LocalizedPilgrimageAmount amountInEur={missing} isEn={isEn} eurClassName="font-semibold text-ink" /></>
                    : t('Não falta nada', 'Nothing left')}</span>
                <span>{t('de', 'of')} {formatPrice(total)}</span>
            </div>

            <div className={s.block}>
                <h2 className={s.heading}>{t('O teu plano', 'Your plan')}</h2>
                <ol className={s.plan}>
                    {steps.map((step, index) => (
                        <li key={step.key} data-state={step.state} style={at(index)}>
                            <i aria-hidden="true">
                                {step.state === 'paid' && <Check size={13} strokeWidth={3} />}
                                {step.state === 'verifying' && <Clock size={14} />}
                            </i>
                            <div><b>{step.label}</b><small>{step.note}</small></div>
                            <LocalizedPilgrimageAmount amountInEur={step.amount} isEn={isEn} className="items-end" eurClassName={s.money} />
                        </li>
                    ))}
                </ol>
            </div>

            {payments.length > 0 && (
                <div className={s.block}>
                    <h2 className={s.heading}>{t('Pagamentos feitos', 'Payments made')}</h2>
                    <ul className={s.history}>
                        {payments.map((payment, index) => {
                            const method = resolvePaymentMethod({ method: payment.method });
                            const online = method.key === 'reduniq' || method.key === 'other';
                            return (
                                <li key={payment.id} style={at(index)}>
                                    <PaymentMark method={method.key} />
                                    <div>
                                        <b>{online
                                            ? t('Pagamento online', 'Online payment')
                                            : method.key === 'transfer'
                                                ? t('Transferência', 'Bank transfer')
                                                : method.key === 'manual' ? t('Registado pela equipa', 'Added by the team') : method.label}</b>
                                        <small>{payment.reviewing ? t('Em análise', 'Under review') : day(payment.created_at)}</small>
                                    </div>
                                    <span className={s.money}>{formatPrice(payment.amount)}</span>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}

            {showPassSoon && (
                <div className={`${s.block} ${s.passSoon}`}>
                    <QrCode size={22} />
                    <div>
                        <b className="font-semibold">{t('Passe de Peregrino', 'Pilgrim Pass')}</b>
                        <p>{t('Aparece aqui quando a inscrição estiver toda paga.', 'It appears here once the registration is fully paid.')}</p>
                    </div>
                </div>
            )}

            <div className={s.links}>
                <Action icon={<CircleHelp size={19} />} onClick={onHelp}>{t('Como funcionam os pagamentos?', 'How do payments work?')}</Action>
                <Action icon={<Utensils size={19} />} onClick={onDietary}>{t('Rever alergias alimentares', 'Review food allergies')}</Action>
                <Action icon={<Printer size={19} />} onClick={() => window.print()}>{t('Imprimir resumo', 'Print summary')}</Action>
            </div>
        </section>
    );
}

function Action({ icon, onClick, children }: { icon: ReactNode; onClick: () => void; children: ReactNode }) {
    return <button type="button" className={s.link} onClick={onClick}>{icon}{children}</button>;
}
