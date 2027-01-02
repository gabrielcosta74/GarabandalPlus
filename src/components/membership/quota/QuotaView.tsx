"use client";

import { isHonoraryType } from '../../../lib/membership-status';
import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { resolvePaymentMethod } from '../../../lib/payment-method';
import { nextChargeAfterPaying } from '../../../lib/quota-autopay-dates';
import type { QuotaAutopayView } from '../../../lib/quota-autopay-view';
import { paidQuotas, readQuota, type QuotaMember, type QuotaPayment } from '../../../lib/quota-view';
import AccountTabs from '../../account/AccountTabs';
import PaymentPanel, { type PanelNotice } from '../../booking/PaymentPanel';
import base from '../../booking/booking.module.css';
import PaymentCurrencyDisplay from '../../pilgrimage/PaymentCurrencyDisplay';
import { QuotaAutopayTerms, QuotaAutopayStatus, QuotaAutopayStopping } from './QuotaAutopay';
import { QuotaCard } from './QuotaCard';
import s from './quota.module.css';

export type QuotaProfile = QuotaMember & {
    nome?: string | null;
    email?: string | null;
    country?: string | null;
    nif?: string | null;
    data_adesao?: string | null;
};

/** O cartão vem primeiro e já escolhido: é o único que pode renovar a quota sozinho. */
const METHODS = ['reduniq_card', 'reduniq_pix', 'reduniq_mbway', 'reduniq_apple_pay', 'reduniq_multibanco'];

export function QuotaView({ isEn, member, payments, charge, processing, error, onPay, onEditInvoice, autopay = null, onAutopay, now }: {
    isEn: boolean;
    member: QuotaProfile;
    /** `null` se não foi possível ler o histórico. */
    payments: QuotaPayment[] | null;
    charge: { baseAmount: number; feeAmount: number; chargedAmount: number };
    processing: boolean;
    error: string | null;
    /** `renews`: com cartão, as próximas quotas saem do mesmo cartão. */
    onPay: (method: string, renews: boolean) => void;
    onEditInvoice: () => void;
    /** A renovação automática, quando esta conta a pode ter. */
    autopay?: QuotaAutopayView | null;
    onAutopay?: (action: 'change_card' | 'stop') => Promise<void>;
    now?: Date;
}) {
    const isEs = useSiteLocale().locale === 'es';
    const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
    const quota = readQuota(member, now);
    const [method, setMethod] = useState(METHODS[0]);
    const [applePay, setApplePay] = useState(false);
    const site = isEs ? 'es' : isEn ? 'en' : 'pt';
    const canRenew = autopay?.status === 'available';
    const renews = canRenew && method === 'reduniq_card';
    // Já renova sozinha, ou está a desligar: não há nada para pagar aqui.
    const handled = autopay?.status === 'active' || autopay?.status === 'stopping';
    const canPay = quota.canPay && !handled;
    useEffect(() => { setApplePay('ApplePaySession' in window); }, []);

    const locale = isEs ? 'es-ES' : isEn ? 'en-GB' : 'pt-PT';
    const money = (value: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(value);
    const day = (date: Date) => date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const until = <b>{day(quota.paidUntil)}</b>;
    const past = paidQuotas(payments ?? []);

    const [title, lead]: [string, ReactNode] = autopay?.status === 'active' && quota.due && quota.kind !== 'late' ? [
        t('A tua quota renova-se sozinha', 'Your annual fee renews itself', 'Tu cuota se renueva sola'),
        <>{t('Estás em dia até ', 'You are up to date until ', 'Estás al día hasta el ')}<b>{day(quota.due)}</b>{t('. Não precisas de fazer nada.', '. You do not need to do anything.', '. No tienes que hacer nada.')}</>,
    ] : ({
        renew: [
            t('Renova a tua quota', 'Renew your annual fee', 'Renueva tu cuota'),
            <>{quota.due && t(`Estás em dia até ${day(quota.due)}. `, `You are up to date until ${day(quota.due)}. `, `Estás al día hasta el ${day(quota.due)}. `)}{t('Se renovares hoje, ficas em dia até ', 'Renew today and you are covered until ', 'Si renuevas hoy, estarás al día hasta el ')}{until}.</>,
        ],
        late: [
            t('Põe a tua quota em dia', 'Bring your fee up to date', 'Pon tu cuota al día'),
            <>{t('Assim que o pagamento for confirmado, voltas a ser membro ativo até ', 'As soon as your payment is confirmed, you are an active member again until ', 'Cuando se confirme el pago, volverás a ser miembro activo hasta el ')}{until}.</>,
        ],
        first: [
            t('Paga a tua primeira quota', 'Pay your first annual fee', 'Paga tu primera cuota'),
            <>{t('Assim que o pagamento for confirmado, és membro até ', 'As soon as your payment is confirmed, you are a member until ', 'Cuando se confirme el pago, serás miembro hasta el ')}{until}.</>,
        ],
        current: [
            t('A tua quota está em dia', 'Your annual fee is up to date', 'Tu cuota está al día'),
            quota.opensOn && <>{t('Não tens nada a pagar. Podes renovar a partir de ', 'You have nothing to pay. You can renew from ', 'No tienes pagos pendientes. Puedes renovar a partir del ')}<b>{day(quota.opensOn)}</b>{autopay?.status === 'available' && t('. Com cartão, a quota passa a renovar-se sozinha', '. If you pay by card, your fee will then renew itself', '. Con tarjeta, la cuota pasará a renovarse sola')}.</>,
        ],
        founder: isHonoraryType(member.tipo_subscricao) ? [
            t('És membro honorífico', 'You are an honorary member', 'Eres miembro honorífico'),
            t('Não pagas quota anual. Obrigado por estares connosco.', 'You pay no annual fee. Thank you for being with us.', 'No tienes que pagar la cuota anual. Gracias por estar con nosotros.'),
        ] : [
            t('És membro fundador', 'You are a founding member', 'Eres miembro fundador'),
            t('Não pagas quota anual. Obrigado por estares connosco desde o início.', 'You pay no annual fee. Thank you for being with us from the start.', 'No tienes que pagar la cuota anual. Gracias por estar con nosotros desde el principio.'),
        ],
    }[quota.kind] as [string, ReactNode]);

    const notice: PanelNotice = error ? { kind: 'error', title: t('O pagamento não abriu', 'The payment did not open', 'No se ha abierto la página de pago'), message: error }
        : autopay?.status === 'available' && autopay.problem ? {
            kind: 'error',
            title: autopay.problem === 'card_expired' ? t('O teu cartão caducou', 'Your card has expired', 'Tu tarjeta ha caducado') : t('O teu cartão foi recusado', 'Your card was declined', 'Tu tarjeta ha sido rechazada'),
            message: t('A quota não foi cobrada e a renovação automática ficou desligada. Podes pagar aqui.', 'Your fee was not charged and automatic renewal was turned off. You can pay here.', 'La cuota no se ha cobrado y la renovación automática se ha desactivado. Puedes pagar aquí.'),
        } : null;
    const at = (index: number) => ({ '--i': index }) as CSSProperties;

    return (
        <div className={base.wrap}>
            <AccountTabs isEn={isEn} path={t('/member/quota', '/en/member/quota', '/es/member/quota')} quota />
            <div className={s.layout} data-pay={canPay || handled}>
                <header className={s.intro}>
                    <h1>{title}</h1>
                    <p>{lead}</p>
                </header>

                <div className={s.cardArea}>
                    <QuotaCard isEn={isEn} member={member} now={now} />
                </div>

                {autopay?.status === 'active' && onAutopay && (
                    <div className={s.pay}><QuotaAutopayStatus locale={site} autopay={autopay} onAction={onAutopay} /></div>
                )}
                {autopay?.status === 'stopping' && <div className={s.pay}><QuotaAutopayStopping locale={site} /></div>}

                {canPay && (
                    <div className={s.pay}>
                        <PaymentPanel
                            isEn={isEn}
                            isEs={isEs}
                            title={t(`Quota de ${quota.year}`, `${quota.year} annual fee`, `Cuota de ${quota.year}`)}
                            due={null}
                            late={false}
                            amount={(
                                <>
                                    <p className={base.amount} data-long="true">{money(charge.baseAmount)}</p>
                                    <div className={base.under}><PaymentCurrencyDisplay amountInEur={charge.baseAmount} label={t('Quota anual', 'Annual fee', 'Cuota anual')} isEn={isEn} /></div>
                                </>
                            )}
                            methods={METHODS.filter((id) => id !== 'reduniq_apple_pay' || applePay)}
                            cardNote={canRenew ? t('Renova automaticamente', 'Renews automatically', 'Se renueva automáticamente') : undefined}
                            automatic={canRenew && (
                                <div className={s.renewal}>
                                    <QuotaAutopayTerms
                                        locale={site}
                                        amount={charge.chargedAmount}
                                        nextOn={nextChargeAfterPaying(member, now)}
                                    />
                                </div>
                            )}
                            method={method}
                            onMethod={setMethod}
                            transferDisabled
                            savedCard={null}
                            fee={charge.feeAmount}
                            total={charge.chargedAmount}
                            formatPrice={money}
                            reviewing={false}
                            processing={processing}
                            uploading={false}
                            uploaded={false}
                            notice={notice}
                            invoiceName={member.nome || null}
                            invoiceNote={null}
                            onEditInvoice={onEditInvoice}
                            onPay={() => onPay(method, renews)}
                            onTransfer={() => undefined}
                            onReload={() => undefined}
                        />
                    </div>
                )}

                {(past.length > 0 || payments === null) && (
                    <section className={s.history} aria-labelledby="quota-history">
                        <h2 id="quota-history">{t('As tuas quotas', 'Your annual fees', 'Tus cuotas')}</h2>
                        {payments === null
                            ? <p className={s.empty}>{t('Não foi possível carregar o histórico. Atualiza a página.', 'We could not load your history. Please refresh the page.', 'No se ha podido cargar el historial. Actualiza la página.')}</p>
                            : (
                                <ol className={base.plan}>
                                    {canPay && (
                                        <li data-state="next" style={at(0)}>
                                            <i aria-hidden="true" />
                                            <div><b>{quota.year}</b><small>{t('Por pagar', 'To pay', 'Pendiente de pago')}</small></div>
                                            <span className={base.money}>{money(charge.baseAmount)}</span>
                                        </li>
                                    )}
                                    {past.map((item, index) => {
                                        const method = resolvePaymentMethod({ method: item.method });
                                        const how = ['other', 'manual', 'reduniq'].includes(method.key) ? null
                                            : isEn && method.key === 'transfer' ? 'Transfer' : isEn && method.key === 'card' ? 'Card' : method.label;
                                        const when = item.paidOn ? t(`Paga a ${day(item.paidOn)}`, `Paid on ${day(item.paidOn)}`, `Pagada el ${day(item.paidOn)}`) : t('Paga', 'Paid', 'Pagada');
                                        return (
                                            <li key={item.id} data-state="paid" style={at(index + 1)}>
                                                <i aria-hidden="true"><Check size={13} strokeWidth={3} /></i>
                                                <div><b>{item.year ?? t('Quota', 'Annual fee', 'Cuota')}</b><small>{[when, how].filter(Boolean).join(', ')}</small></div>
                                                <span className={base.money}>{money(item.amount)}</span>
                                            </li>
                                        );
                                    })}
                                </ol>
                            )}
                    </section>
                )}
            </div>
        </div>
    );
}
