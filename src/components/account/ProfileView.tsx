"use client";

import { useSiteLocale } from '../../contexts/LocaleContext';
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
    const isEs = useSiteLocale().locale === 'es';
    const t = (pt: string, en: string, es: string) => isEs ? es : isEn ? en : pt;
    const quota = readQuota(member);
    const country = resolveCountryMeta(member.country || null);
    const taxId = country?.code === 'BR' ? 'CPF' : country?.code === 'PT' ? 'NIF' : t('NIF ou CPF', 'Tax ID', 'NIF o CPF');
    const zipLine = [member.postal_code, member.city].filter(Boolean).join(' ');
    const address = [member.address, zipLine, country?.name || member.country].filter(Boolean);
    // Sem cidade, a fatura não sai sozinha.
    const incomplete = !member.address || !member.postal_code || !member.city;

    const fact = (label: string, value: ReactNode) => (
        <div>
            <div><dt>{label}</dt><dd>{value || <span className={s.quiet}>{t('Por preencher', 'Not filled in', 'Sin completar')}</span>}</dd></div>
        </div>
    );
    const action = (label: string, value: string, button: ReactNode, onClick: () => void, danger = false) => (
        <div>
            <div><b>{label}</b><small>{value}</small></div>
            <button type="button" className={`${base.soft} ${s.small} ${danger ? s.danger : ''}`} onClick={onClick} disabled={busy}>{button}</button>
        </div>
    );

    const until = quota.due?.toLocaleDateString(isEn ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const quotaPath = t('/member/quota', '/en/member/quota', '/es/member/quota');
    const [trip] = upcomingTrips(trips ?? []);
    const owed = trip ? amountLeft(trip) : 0;

    /** O que há a fazer ou a saber agora. A quota por pagar está em grande no topo (`QuotaHero`). */
    const next: { icon: LucideIcon; title: string; text: string; button: string; go: string | (() => void) }[] = [];
    if (quota.kind === 'current') next.push({ icon: BadgeCheck, title: t('A tua quota está em dia', 'Your annual fee is up to date', 'Tu cuota está al día'), text: t(`Até ${until}`, `Until ${until}`, `Até ${until}`), button: t('Ver', 'View', 'Ver'), go: quotaPath });
    if (trip) {
        next.push({
            icon: MapPin,
            title: trip.pilgrimage.title,
            text: `${t('Partida a', 'Departs on', 'Salida el')} ${civilDate(trip.pilgrimage.start_date, isEn)}. ${owed > 0.01 ? `${t('Falta pagar', 'Still to pay', 'Pendiente de pago')} ${money(owed, isEn)}` : t('Tudo pago', 'Fully paid', 'Todo pagado')}`,
            button: t('Ver', 'View', 'Ver'),
            go: tripHref(trip, isEn),
        });
    } else if (trips) {
        next.push({ icon: MapPin, title: t('Vem connosco em peregrinação', 'Join us on a pilgrimage', 'Ven de peregrinación con nosotros'), text: t('Ainda não tens nenhuma marcada', 'You have none booked yet', 'No tienes ningún viaje previsto'), button: t('Escolher', 'Choose', 'Elegir'), go: t('/peregrinacoes', '/en/pilgrimages', '/es/peregrinaciones') });
    }
    if (incomplete) next.push({ icon: House, title: t('Completa a tua morada', 'Complete your address', 'Completa tu dirección'), text: t('Para as encomendas e as faturas', 'For your orders and invoices', 'Para pedidos y facturas'), button: t('Completar', 'Complete', 'Completar'), go: onEdit });

    return (
        <>
            <section className={s.now} data-card={!quota.canPay} aria-label={t('Agora', 'Now', 'Ahora')}>
                {!quota.canPay && (
                    <Link href={quotaPath} className={s.cardLink} aria-label={t('Ver a minha quota', 'View my annual fee', 'Ver mi cuota')}>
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
                    <h2 id="details">{t('Os teus dados', 'Your details', 'Tus datos')}</h2>
                    <button type="button" className={`${base.soft} ${s.small} ${s.edit}`} onClick={onEdit}>{t('Editar', 'Edit', 'Editar')}</button>
                    <dl className={s.rows}>
                        {fact(t('Nome', 'Name', 'Nombre'), member.nome)}
                        {fact(t('Telefone', 'Phone', 'Teléfono'), member.telefone)}
                        {fact(taxId, member.nif)}
                        {fact(t('Morada', 'Address', 'Dirección'), address.length > 0 && address.map((line) => <span key={line} className="block">{line}</span>))}
                    </dl>
                </section>
                <section className={s.panel} aria-labelledby="access">
                    <h2 id="access">{t('Entrar na conta', 'Signing in', 'Iniciar sesión')}</h2>
                    <div className={s.rows}>
                        {action('Email', email, t('Mudar', 'Change', 'Cambiar'), onEmail)}
                        {action(t('Palavra-passe', 'Password', 'Contraseña'), t('Escolhe uma nova', 'Choose a new one', 'Elige una nueva'), t('Mudar', 'Change', 'Cambiar'), onPassword)}
                        {action(t('Este aparelho', 'This device', 'Este dispositivo'), t('Tens a sessão iniciada', 'You are signed in', 'Has iniciado sesión'), t('Sair', 'Sign out', 'Cerrar sesión'), onSignOut)}
                        {action(t('Todos os aparelhos', 'All devices', 'Todos los dispositivos'), t('Se perdeste o telemóvel, por exemplo', 'If you lost your phone, for example', 'Por ejemplo, si has perdido el móvil'), busy ? <Loader2 size={18} className={base.spin} /> : t('Sair de todos', 'Sign out of all', 'Cerrar todas las sesiones'), onSignOutAll, true)}
                    </div>
                    {problem && <p role="alert" className={s.danger}>{problem}</p>}
                </section>
            </div>
            <AppBanner isEn={isEn} />
        </>
    );
}
