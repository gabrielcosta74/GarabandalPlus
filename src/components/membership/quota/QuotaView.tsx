"use client";

import { useSiteLocale } from '../../../contexts/LocaleContext';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { resolveCountryMeta } from '../../../lib/country-utils';
import { resolvePaymentMethod } from '../../../lib/payment-method';
import { paidQuotas, readQuota, type QuotaMember, type QuotaPayment } from '../../../lib/quota-view';
import AccountTabs from '../../account/AccountTabs';
import PaymentPanel, { type PanelNotice } from '../../booking/PaymentPanel';
import base from '../../booking/booking.module.css';
import PaymentCurrencyDisplay from '../../pilgrimage/PaymentCurrencyDisplay';
import { QuotaCard } from './QuotaCard';
import s from './quota.module.css';

export type QuotaProfile = QuotaMember & {
    nome?: string | null;
    email?: string | null;
    country?: string | null;
    nif?: string | null;
    data_adesao?: string | null;
};

/** O mais usado em cada país vem primeiro e já escolhido. */
const METHODS: Record<string, string[]> = {
    PT: ['reduniq_mbway', 'reduniq_card', 'reduniq_apple_pay', 'reduniq_multibanco', 'reduniq_pix'],
    BR: ['reduniq_pix', 'reduniq_card', 'reduniq_apple_pay', 'reduniq_mbway', 'reduniq_multibanco'],
};
const ELSEWHERE = ['reduniq_card', 'reduniq_apple_pay', 'reduniq_pix', 'reduniq_mbway', 'reduniq_multibanco'];

export function QuotaView({ isEn, member, payments, charge, processing, error, onPay, onEditInvoice, automatic = null, now }: {
    isEn: boolean;
    member: QuotaProfile;
    /** `null` se não foi possível ler o histórico. */
    payments: QuotaPayment[] | null;
    charge: { baseAmount: number; feeAmount: number; chargedAmount: number };
    processing: boolean;
    error: string | null;
    onPay: (method: string) => void;
    onEditInvoice: () => void;
    /** A escolha de renovar sozinho no cartão, quando existir. */
    automatic?: ReactNode;
    now?: Date;
}) {
    const isEs = useSiteLocale().locale === 'es';
    const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
    const quota = readQuota(member, now);
    const order = METHODS[resolveCountryMeta(member.country || null)?.code || ''] || ELSEWHERE;
    const [picked, setPicked] = useState<string | null>(null);
    const [applePay, setApplePay] = useState(false);
    useEffect(() => { setApplePay('ApplePaySession' in window); }, []);

    const locale = isEn ? 'en-GB' : 'pt-PT';
    const money = (value: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(value);
    const day = (date: Date) => date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const until = <b>{day(quota.paidUntil)}</b>;
    const past = paidQuotas(payments ?? []);

    const [title, lead]: [string, ReactNode] = {
        renew: [
            t('Renova a tua quota', 'Renew your annual fee', 'Renueva tu cuota'),
            <>{quota.due && t(`Estás em dia até ${day(quota.due)}. `, `You are up to date until ${day(quota.due)}. `, `Estás em dia até ${day(quota.due)}. `)}{t('Se renovares hoje, ficas em dia até ', 'Renew today and you are covered until ', 'Si renuevas hoy, estarás al día hasta el ')}{until}.</>,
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
            quota.opensOn && <>{t('Não tens nada a pagar. Podes renovar a partir de ', 'You have nothing to pay. You can renew from ', 'No tienes pagos pendientes. Puedes renovar a partir del ')}<b>{day(quota.opensOn)}</b>.</>,
        ],
        founder: [
            t('És membro fundador', 'You are a founding member', 'Eres miembro fundador'),
            t('Não pagas quota anual. Obrigado por estares connosco desde o início.', 'You pay no annual fee. Thank you for being with us from the start.', 'No tienes que pagar la cuota anual. Gracias por estar con nosotros desde el principio.'),
        ],
    }[quota.kind] as [string, ReactNode];

    const notice: PanelNotice = error ? { kind: 'error', title: t('O pagamento não abriu', 'The payment did not open', 'No se ha abierto la página de pago'), message: error } : null;
    const at = (index: number) => ({ '--i': index }) as CSSProperties;

    return (
        <div className={base.wrap}>
            <AccountTabs isEn={isEn} path={t('/member/quota', '/en/member/quota', '/es/member/quota')} quota />
            <div className={s.layout} data-pay={quota.canPay}>
                <header className={s.intro}>
                    <h1>{title}</h1>
                    <p>{lead}</p>
                </header>

                <div className={s.cardArea}>
                    <QuotaCard isEn={isEn} member={member} now={now} />
                </div>

                {quota.canPay && (
                    <div className={s.pay}>
                        <PaymentPanel
                            isEn={isEn}
                            title={t(`Quota de ${quota.year}`, `${quota.year} annual fee`, `Cuota de ${quota.year}`)}
                            due={null}
                            late={false}
                            amount={(
                                <>
                                    <p className={base.amount} data-long="true">{money(charge.baseAmount)}</p>
                                    <div className={base.under}><PaymentCurrencyDisplay amountInEur={charge.baseAmount} label={t('Quota anual', 'Annual fee', 'Cuota anual')} isEn={isEn} /></div>
                                </>
                            )}
                            methods={order.filter((method) => method !== 'reduniq_apple_pay' || applePay)}
                            automatic={automatic}
                            method={picked ?? order[0]}
                            onMethod={setPicked}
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
                            onPay={() => onPay(picked ?? order[0])}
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
                                    {quota.canPay && (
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
                                        const when = item.paidOn ? t(`Paga a ${day(item.paidOn)}`, `Paid on ${day(item.paidOn)}`, `Paga a ${day(item.paidOn)}`) : t('Paga', 'Paid', 'Pagada');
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
