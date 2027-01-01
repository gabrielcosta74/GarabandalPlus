"use client";

import { useSiteLocale } from '../../../contexts/LocaleContext';
import Image from 'next/image';
import Link from 'next/link';
import { getMembershipAmountClient } from '../../../lib/membership-pricing';
import { useRenewalInvite } from '../../../lib/quota-autopay-client';
import { readQuota, type QuotaMember } from '../../../lib/quota-view';
import base from '../../booking/booking.module.css';
import s from './hero.module.css';

const date = (value: Date, isEn: boolean, isEs: boolean) => value.toLocaleDateString(isEs ? 'es-ES' : isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** O que dizer a quem pode pagar a quota; `null` para quem não tem nada a pagar. */
export function quotaInvite(member: QuotaMember | null, isEn: boolean, now?: Date, isEs = false) {
    const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
    const quota = readQuota(member, now);
    if (!quota.canPay) return null;
    const amount = getMembershipAmountClient();
    const price = new Intl.NumberFormat(isEs ? 'es-ES' : isEn ? 'en-GB' : 'pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
    const pay = t('/member/quota', '/en/member/quota', '/es/member/quota');
    const until = date(quota.paidUntil, isEn, isEs);
    if (quota.kind === 'first') {
        return {
            kind: quota.kind, price, href: t('/tornar-membro', '/en/become-member', '/es/hazte-miembro'),
            status: null,
            title: t('Faz parte do Apostolado', 'Be part of the Apostolate', 'Forma parte del Apostolado'),
            text: t('Como membro, ajudas a levar a mensagem de Garabandal a mais pessoas.', 'As a member, you help bring the message of Garabandal to more people.', 'Como miembro, ayudas a llevar el mensaje de Garabandal a más personas.'),
            button: t('Ser membro', 'Become a member', 'Hazte miembro'),
        };
    }
    const late = quota.kind === 'late';
    return {
        kind: quota.kind, price, href: pay,
        status: late
            ? (quota.due ? t(`Venceu a ${date(quota.due, isEn, isEs)}`, `Expired on ${date(quota.due, isEn, isEs)}`, `Venció el ${date(quota.due, isEn, isEs)}`) : t('Em atraso', 'Overdue', 'Pendiente'))
            : quota.due && t(`Em dia até ${date(quota.due, isEn, isEs)}`, `Up to date until ${date(quota.due, isEn, isEs)}`, `Al día hasta el ${date(quota.due, isEn, isEs)}`),
        title: late ? t('Põe a tua quota em dia', 'Bring your fee up to date', 'Pon tu cuota al día') : t('Renova a tua quota', 'Renew your annual fee', 'Renueva tu cuota'),
        text: late ? t(`Voltas a ser membro ativo até ${until}.`, `You become an active member again until ${until}.`, `Volverás a ser miembro activo hasta el ${until}.`) : t(`Renova agora e ficas em dia até ${until}.`, `Renew now and you are covered until ${until}.`, `Renueva ahora y estarás al día hasta el ${until}.`),
        button: late ? t('Pagar a quota', 'Pay the fee', 'Pagar la cuota') : t('Renovar agora', 'Renew now', 'Renovar ahora'),
    };
}

/** O convite a renovar, em grande, no topo do perfil. */
export default function QuotaHero({ isEn, member, now }: { isEn: boolean; member: QuotaMember | null; now?: Date }) {
    const isEs = useSiteLocale().locale === 'es';
    const invite = useRenewalInvite(quotaInvite(member, isEn, now, isEs));
    if (!invite) return null;
    return (
        <section className={s.hero} data-kind={invite.kind} aria-labelledby="quota-hero">
            <Image src="/images/nossasenhoragarabandal.jpg" alt="" fill priority sizes="(max-width: 767px) 100vw, 500px" className={s.art} />
            <div className={s.words}>
                {invite.status && <p className={s.status}><i aria-hidden="true" />{invite.status}</p>}
                <h2 id="quota-hero">{invite.title}</h2>
                <p className={s.text}>{invite.text}</p>
                <div className={s.act}>
                    <Link href={invite.href} className={`${base.solid} ${s.go}`}>{invite.button}</Link>
                    <p className={s.price}><b>{invite.price}</b> {isEn ? 'a year' : 'por ano'}</p>
                </div>
            </div>
        </section>
    );
}
