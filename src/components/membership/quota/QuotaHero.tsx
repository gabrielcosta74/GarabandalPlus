import Image from 'next/image';
import Link from 'next/link';
import { getMembershipAmountClient } from '../../../lib/membership-pricing';
import { readQuota, type QuotaMember } from '../../../lib/quota-view';
import base from '../../booking/booking.module.css';
import s from './hero.module.css';

const date = (value: Date, isEn: boolean) => value.toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** O que dizer a quem pode pagar a quota; `null` para quem não tem nada a pagar. */
export function quotaInvite(member: QuotaMember | null, isEn: boolean, now?: Date) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const quota = readQuota(member, now);
    if (!quota.canPay) return null;
    const amount = getMembershipAmountClient();
    const price = new Intl.NumberFormat(isEn ? 'en-GB' : 'pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
    const pay = t('/member/quota', '/en/member/quota');
    const until = date(quota.paidUntil, isEn);
    if (quota.kind === 'first') {
        return {
            kind: quota.kind, price, href: t('/tornar-membro', '/en/become-member'),
            status: null,
            title: t('Faz parte do Apostolado', 'Be part of the Apostolate'),
            text: t('Como membro, ajudas a levar a mensagem de Garabandal a mais pessoas.', 'As a member, you help bring the message of Garabandal to more people.'),
            button: t('Ser membro', 'Become a member'),
        };
    }
    const late = quota.kind === 'late';
    return {
        kind: quota.kind, price, href: pay,
        status: late
            ? (quota.due ? t(`Venceu a ${date(quota.due, isEn)}`, `Expired on ${date(quota.due, isEn)}`) : t('Em atraso', 'Overdue'))
            : quota.due && t(`Em dia até ${date(quota.due, isEn)}`, `Up to date until ${date(quota.due, isEn)}`),
        title: late ? t('Põe a tua quota em dia', 'Bring your fee up to date') : t('Renova a tua quota', 'Renew your annual fee'),
        text: late ? t(`Voltas a ser membro ativo até ${until}.`, `You become an active member again until ${until}.`) : t(`Renova agora e ficas em dia até ${until}.`, `Renew now and you are covered until ${until}.`),
        button: late ? t('Pagar a quota', 'Pay the fee') : t('Renovar agora', 'Renew now'),
    };
}

/** O convite a renovar, em grande, no topo do perfil. */
export default function QuotaHero({ isEn, member, now }: { isEn: boolean; member: QuotaMember | null; now?: Date }) {
    const invite = quotaInvite(member, isEn, now);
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
