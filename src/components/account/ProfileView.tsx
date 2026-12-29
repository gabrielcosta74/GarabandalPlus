"use client";

import type { ReactNode } from 'react';
import Link from 'next/link';
import { BadgeCheck, Camera, House, Loader2, MapPin, type LucideIcon } from 'lucide-react';
import { resolveCountryMeta } from '../../lib/country-utils';
import { readQuota, type QuotaMember } from '../../lib/quota-view';
import base from '../booking/booking.module.css';
import { QuotaCard } from '../membership/quota/QuotaCard';
import AppBanner from './AppBanner';
import { civilDate, money } from './format';
import { amountLeft, tripHref, upcomingTrips, type Trip } from './trips';
import s from './area.module.css';

export type AccountMember = QuotaMember & Partial<Record<'nome' | 'avatar_url' | 'telefone' | 'nif' | 'address' | 'postal_code' | 'city' | 'country' | 'data_adesao', string | null>>;

export function AccountAvatar({ isEn, member, onEdit }: { isEn: boolean; member: AccountMember; onEdit: () => void }) {
    return (
        <button type="button" className={s.avatar} onClick={onEdit} aria-label={isEn ? 'Change photo' : 'Mudar foto'}>
            {member.avatar_url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={member.avatar_url} alt="" />
                : <span>{(member.nome || '?').charAt(0)}</span>}
            <span className={s.camera}><Camera size={17} /></span>
        </button>
    );
}

export function ProfileView({ isEn, member, trips, email, busy, problem, onEdit, onEmail, onPassword, onSignOut, onSignOutAll }: {
    isEn: boolean;
    member: AccountMember;
    /** `undefined` enquanto não se sabe. */
    trips?: Trip[];
    email: string;
    busy: boolean;
    problem: string;
    onEdit: () => void;
    onEmail: () => void;
    onPassword: () => void;
    onSignOut: () => void;
    onSignOutAll: () => void;
}) {
    const t = (pt: string, en: string) => (isEn ? en : pt);
    const quota = readQuota(member);
    const country = resolveCountryMeta(member.country || null);
    const taxId = country?.code === 'BR' ? 'CPF' : country?.code === 'PT' ? 'NIF' : t('NIF ou CPF', 'Tax ID');
    const zipLine = [member.postal_code, member.city].filter(Boolean).join(' ');
    const address = [member.address, zipLine, country?.name || member.country].filter(Boolean);
    // Sem cidade, a fatura não sai sozinha.
    const incomplete = !member.address || !member.postal_code || !member.city;

    const fact = (label: string, value: ReactNode) => (
        <div>
            <div><dt>{label}</dt><dd>{value || <span className={s.quiet}>{t('Por preencher', 'Not filled in')}</span>}</dd></div>
        </div>
    );
    const action = (label: string, value: string, button: ReactNode, onClick: () => void, danger = false) => (
        <div>
            <div><b>{label}</b><small>{value}</small></div>
            <button type="button" className={`${base.soft} ${s.small} ${danger ? s.danger : ''}`} onClick={onClick} disabled={busy}>{button}</button>
        </div>
    );

    const until = quota.due?.toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const quotaPath = t('/member/quota', '/en/member/quota');
    const [trip] = upcomingTrips(trips ?? []);
    const owed = trip ? amountLeft(trip) : 0;

    /** O que há a fazer ou a saber agora. A quota por pagar está em grande no topo (`QuotaHero`). */
    const next: { icon: LucideIcon; title: string; text: string; button: string; go: string | (() => void) }[] = [];
    if (quota.kind === 'current') next.push({ icon: BadgeCheck, title: t('A tua quota está em dia', 'Your annual fee is up to date'), text: t(`Até ${until}`, `Until ${until}`), button: t('Ver', 'View'), go: quotaPath });
    if (trip) {
        next.push({
            icon: MapPin,
            title: trip.pilgrimage.title,
            text: `${t('Partida a', 'Departs on')} ${civilDate(trip.pilgrimage.start_date, isEn)}. ${owed > 0.01 ? `${t('Falta pagar', 'Still to pay')} ${money(owed, isEn)}` : t('Tudo pago', 'Fully paid')}`,
            button: t('Ver', 'View'),
            go: tripHref(trip, isEn),
        });
    } else if (trips) {
        next.push({ icon: MapPin, title: t('Vem connosco em peregrinação', 'Join us on a pilgrimage'), text: t('Ainda não tens nenhuma marcada', 'You have none booked yet'), button: t('Escolher', 'Choose'), go: t('/peregrinacoes', '/en/pilgrimages') });
    }
    if (incomplete) next.push({ icon: House, title: t('Completa a tua morada', 'Complete your address'), text: t('Para as encomendas e as faturas', 'For your orders and invoices'), button: t('Completar', 'Complete'), go: onEdit });

    return (
        <>
            <section className={s.now} data-card={!quota.canPay} aria-label={t('Agora', 'Now')}>
                {!quota.canPay && (
                    <Link href={quotaPath} className={s.cardLink} aria-label={t('Ver a minha quota', 'View my annual fee')}>
                        <QuotaCard isEn={isEn} member={member} />
                    </Link>
                )}
                <div className={s.rows}>
                    {next.map(({ icon: Icon, title, text, button, go }) => {
                        const look = `${base.soft} ${s.small}`;
                        return (
                            <div key={title}>
                                <span className={s.icon}><Icon size={21} strokeWidth={1.8} aria-hidden /></span>
                                <div><b>{title}</b><small>{text}</small></div>
                                {typeof go === 'string' ? <Link href={go} className={look} aria-label={`${button}: ${title}`}>{button}</Link> : <button type="button" className={look} onClick={go}>{button}</button>}
                            </div>
                        );
                    })}
                </div>
            </section>

            <div className={s.panels}>
                <section className={s.panel} aria-labelledby="details">
                    <h2 id="details">{t('Os teus dados', 'Your details')}</h2>
                    <button type="button" className={`${base.soft} ${s.small} ${s.edit}`} onClick={onEdit}>{t('Editar', 'Edit')}</button>
                    <dl className={s.rows}>
                        {fact(t('Nome', 'Name'), member.nome)}
                        {fact(t('Telefone', 'Phone'), member.telefone)}
                        {fact(taxId, member.nif)}
                        {fact(t('Morada', 'Address'), address.length > 0 && address.map((line) => <span key={line} className="block">{line}</span>))}
                    </dl>
                </section>
                <section className={s.panel} aria-labelledby="access">
                    <h2 id="access">{t('Entrar na conta', 'Signing in')}</h2>
                    <div className={s.rows}>
                        {action('Email', email, t('Mudar', 'Change'), onEmail)}
                        {action(t('Palavra-passe', 'Password'), t('Escolhe uma nova', 'Choose a new one'), t('Mudar', 'Change'), onPassword)}
                        {action(t('Este aparelho', 'This device'), t('Tens a sessão iniciada', 'You are signed in'), t('Sair', 'Sign out'), onSignOut)}
                        {action(t('Todos os aparelhos', 'All devices'), t('Se perdeste o telemóvel, por exemplo', 'If you lost your phone, for example'), busy ? <Loader2 size={18} className={base.spin} /> : t('Sair de todos', 'Sign out of all'), onSignOutAll, true)}
                    </div>
                    {problem && <p role="alert" className={s.danger}>{problem}</p>}
                </section>
            </div>
            <AppBanner isEn={isEn} />
        </>
    );
}
