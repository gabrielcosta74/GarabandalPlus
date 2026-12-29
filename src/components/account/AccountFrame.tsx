"use client";

import type { ReactNode } from 'react';
import { useSiteLocale } from '../../contexts/LocaleContext';
import Link from 'next/link';
import { AlertCircle, ChevronRight, Loader2, Users, type LucideIcon } from 'lucide-react';
import base from '../booking/booking.module.css';
import AccountTabs from './AccountTabs';
import { accountAreas } from './areas';
import s from './area.module.css';

export default function AccountFrame({ isEn, path, quota, member, late = false, title, subtitle, avatar, lead, children }: {
    isEn: boolean;
    path: string | null;
    /** Já é ou já foi membro. */
    quota: boolean;
    /** Membro ativo. */
    member: boolean;
    /** Quota em atraso: aviso com ligação para pagar. */
    late?: boolean;
    title: string;
    subtitle?: ReactNode;
    avatar?: ReactNode;
    /** O mais importante, antes das áreas. */
    lead?: ReactNode;
    children: ReactNode;
}) {
    const isEs = useSiteLocale().locale === 'es';
    const [profile, ...areas] = accountAreas(isEn, quota, isEs);
    const home = path === profile.paths[0];
    const parts = areas.find((area) => area.paths.length > 1 && !!path && area.paths.includes(path))?.paths;

    return (
        <main className={`${base.page} ${s.page}`}>
            <div className={base.wrap}>
                <AccountTabs isEn={isEn} path={path} quota={quota} />
                {/* No perfil, o aviso já está na lista. */}
                {late && !home && (
                    <Link href={isEs ? '/es/member/quota' : isEn ? '/en/member/quota' : '/member/quota'} className={`${base.alert} ${s.late}`}>
                        <AlertCircle size={22} />
                        <span><b className="font-semibold">{isEs ? 'Tu cuota está pendiente de pago' : isEn ? 'Your annual fee is overdue' : 'A tua quota está em atraso'}</b></span>
                        <span className="!flex-none font-semibold">{isEn ? 'Pay' : 'Pagar'}</span>
                        <ChevronRight size={20} />
                    </Link>
                )}
                <header className={s.head}>
                    {avatar}
                    <div className="min-w-0">
                        <h1>{title}</h1>
                        {subtitle && <p>{subtitle}</p>}
                    </div>
                </header>
                {lead}
                {home && (
                    <nav className={s.tiles} aria-label={isEs ? 'Tus áreas' : isEn ? 'Your areas' : 'As tuas áreas'}>
                        {areas.map(({ paths, label, icon: Icon }) => <Link key={label} href={paths[0]}><Icon size={22} strokeWidth={1.8} aria-hidden />{label}</Link>)}
                        {member && <Link href={isEs ? '/es/member' : isEn ? '/en/member' : '/member'} className={s.wide}><Users size={22} strokeWidth={1.8} aria-hidden />{isEs ? 'Área de miembros' : isEn ? 'Member area' : 'Área de membro'}</Link>}
                    </nav>
                )}
                {parts && (
                    <nav className={s.parts} aria-label={isEn ? 'Purchases' : 'Compras'}>
                        {parts.map((href, index) => (
                            <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
                                {(isEs ? ['Pedidos', 'Libros digitales'] : isEn ? ['Orders', 'Digital books'] : ['Encomendas', 'Livros digitais'])[index]}
                            </Link>
                        ))}
                    </nav>
                )}
                {children}
                <p className={s.help}>
                    {isEs ? '¿Necesitas ayuda? ' : isEn ? 'Need help? ' : 'Precisas de ajuda? '}
                    <a href="https://wa.me/351915206815" target="_blank" rel="noopener noreferrer">{isEs ? 'Escríbenos por WhatsApp' : isEn ? 'Message us on WhatsApp' : 'Fala connosco no WhatsApp'}</a>
                </p>
            </div>
        </main>
    );
}

export function Waiting({ isEn }: { isEn: boolean }) {
    const isEs = useSiteLocale().locale === 'es';
    return <div className={s.wait} role="status" aria-label={isEs ? 'Cargando' : isEn ? 'Loading' : 'A carregar'}><Loader2 size={28} className={base.spin} /></div>;
}

/** Página vazia, como a do carrinho. */
export function Empty({ icon: Icon, title, text, href, action }: { icon: LucideIcon; title: string; text: string; href: string; action: string }) {
    return (
        <div className={base.center}>
            <span className={base.badge}><Icon size={26} strokeWidth={1.7} aria-hidden /></span>
            <h2>{title}</h2>
            <p>{text}</p>
            <Link href={href} className={base.solid}>{action}</Link>
        </div>
    );
}

export function LoadProblem({ isEn, onRetry }: { isEn: boolean; onRetry: () => void }) {
    const isEs = useSiteLocale().locale === 'es';
    return (
        <div className={base.center} role="alert">
            <span className={base.badge}><AlertCircle size={26} strokeWidth={1.7} aria-hidden /></span>
            <h2>{isEs ? 'No se ha podido cargar esta página' : isEn ? 'We could not load this page' : 'Não foi possível carregar esta página'}</h2>
            <p>{isEs ? 'Comprueba tu conexión a Internet y vuelve a intentarlo.' : isEn ? 'Check your connection and try again.' : 'Confirma a ligação à internet e tenta outra vez.'}</p>
            <button type="button" className={base.solid} onClick={onRetry}>{isEs ? 'Volver a intentarlo' : isEn ? 'Try again' : 'Tentar outra vez'}</button>
        </div>
    );
}
