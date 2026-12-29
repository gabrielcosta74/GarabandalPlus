'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Heart, Home, MapPin, Menu, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useSiteLocale } from '../../contexts/LocaleContext';
import { usePilgrimagePaymentAlerts } from '../../contexts/PilgrimagePaymentAlertsContext';
import { getPublicLocaleFromPathname } from '../../lib/locale-routing';
import { isLibraryPath } from './header-surface';
import { useOnHomeHero } from './useOnHomeHero';
import { trackMobileNav, type MobilePanel } from './MobileChrome';

interface MobileBottomNavProps {
    panel: MobilePanel | null;
    onTogglePanel: (panel: MobilePanel) => void;
    onNavigate: () => void;
}

type NavItemProps = {
    href?: string;
    icon: LucideIcon;
    label: string;
    target: string;
    panelKey?: MobilePanel;
    /** Quando o endereço não chega para saber: muitos artigos começam por «/garabandal-…». */
    active?: boolean;
    /** Cor do ponto de aviso, quando há um pagamento em aberto. */
    dot?: string;
    pathname: string | null;
    dark: boolean;
} & MobileBottomNavProps;

// Fora do componente da barra: definido lá dentro, cada atualização recriava os
// botões e um toque a meio perdia-se.
function NavItem({ href, icon: Icon, label, target, panelKey, active, dot, pathname, dark, panel, onTogglePanel, onNavigate }: NavItemProps) {
    const isActive = panelKey
        ? panel === panelKey
        : panel === null && (active ?? (!!href && (pathname === href || (href !== '/' && href !== '/en' && href !== '/es' && !!pathname?.startsWith(href + '/')))));

    const content = (
        <motion.div
            whileTap={{ scale: 0.85 }}
            transition={{ type: 'spring', stiffness: 500, damping: 22 }}
            className={cn(
                'flex flex-col items-center justify-center gap-1 transition-colors duration-300',
                dark ? (isActive ? 'text-white' : 'text-white/65') : isActive ? 'text-brand' : 'text-slate-700'
            )}
        >
            <span className="relative">
                <Icon
                    className={cn('h-6 w-6', isActive && 'fill-current')}
                    strokeWidth={isActive ? 2.2 : 2}
                />
                {dot && <span aria-hidden="true" className={cn('absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full ring-2', dark ? 'ring-black' : 'ring-white', dot)} />}
            </span>
            <span className={cn(
                'text-[11px] leading-none tracking-tight',
                isActive ? `font-bold ${dark ? '' : 'text-brand-700'}` : 'font-medium'
            )}>{label}</span>
        </motion.div>
    );

    if (panelKey) {
        return (
            <button
                type="button"
                onClick={() => { trackMobileNav('bottom', target); onTogglePanel(panelKey); }}
                aria-expanded={isActive}
                aria-controls={isActive ? 'mobile-nav-panel' : undefined}
                className="flex flex-1 items-center justify-center py-2 outline-none touch-manipulation">
                {content}
            </button>
        );
    }

    return (
        <Link href={href!} onClick={() => { trackMobileNav('bottom', target); onNavigate(); }} className="flex flex-1 items-center justify-center py-2 outline-none touch-manipulation">
            {content}
        </Link>
    );
}

export default function MobileBottomNav({ panel, onTogglePanel, onNavigate }: MobileBottomNavProps) {
    const pathname = usePathname();
    const [isVisible, setIsVisible] = useState(true);
    const [hidden, setHidden] = useState(false);
    const lastScroll = useRef(0);
    const { t, locale } = useSiteLocale();
    const { primaryAlert } = usePilgrimagePaymentAlerts();
    const isPanelOpen = panel !== null;
    // Sobre o hero preto da página inicial e na página «Garabandal», a barra também é preta.
    const onHomeHero = useOnHomeHero();
    const dark = (onHomeHero || isLibraryPath(pathname)) && !isPanelOpen;
    // A página «Garabandal» só existe em português e inglês; nos outros idiomas fica o painel dos temas.
    const navLocale = getPublicLocaleFromPathname(pathname);
    const hasLibrary = navLocale === 'pt' || navLocale === 'en' || navLocale === 'es';

    // Smart Visibility Logic — hide on routes with their own sticky bottom actions
    useEffect(() => {
        const isConflictRoute =
            (pathname?.startsWith('/peregrinacoes/') && pathname.split('/').length > 2 && !pathname.includes('/minhas-inscricoes')) ||
            (pathname?.startsWith('/en/pilgrimages/') && pathname.split('/').length > 3 && !pathname.includes('/my-registrations')) ||
            pathname?.includes('/portal-oracoes') ||
            pathname?.includes('/tornar-membro') ||
            pathname?.includes('/become-member');

        setIsVisible(!isConflictRoute);
    }, [pathname]);

    // Dynamic hide-on-scroll-down, reveal-on-scroll-up
    useEffect(() => {
        const onScroll = () => {
            const y = window.scrollY;
            const goingDown = y > lastScroll.current;
            // Only react to meaningful movement to avoid jitter
            if (Math.abs(y - lastScroll.current) > 6) {
                setHidden(goingDown && y > 320);
                lastScroll.current = y;
            }
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    if (!isVisible) return null;

    const shared = { pathname, dark, panel, onTogglePanel, onNavigate };

    return (
        <motion.div
            initial={false}
            animate={{ y: hidden && !isPanelOpen ? 160 : 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
                'fixed bottom-0 left-0 right-0 z-[90] border-t backdrop-blur-2xl transition-colors duration-300 lg:hidden pb-[env(safe-area-inset-bottom,16px)]',
                isPanelOpen ? 'border-slate-200 bg-white' : dark ? 'border-white/10 bg-[#080808]/85' : 'border-white/40 bg-white/70 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] supports-[backdrop-filter]:bg-white/55'
            )}
        >
            <div className="flex h-16 items-center justify-between px-2 pt-1">
                <NavItem {...shared} href={t.urls.home} icon={Home} label={t.mobileNav.home} target="home" />
                {hasLibrary
                    ? <NavItem {...shared} href={t.urls.library} icon={BookOpen} label="Garabandal" target="garabandal" active={isLibraryPath(pathname)} />
                    : <NavItem {...shared} icon={BookOpen} label="Garabandal" target="garabandal" panelKey="garabandal" />}
                <NavItem {...shared} href={t.urls.pilgrimages} icon={MapPin} label={t.mobileNav.pilgrimages} target="pilgrimages" />
                <NavItem {...shared} href={t.urls.donations} icon={Heart} label={locale === 'es' ? 'Donar' : locale === 'en' ? 'Donate' : 'Doar'} target="donations" />
                <NavItem {...shared} icon={Menu} label={t.mobileNav.menu} target="menu" panelKey="menu" dot={primaryAlert ? (primaryAlert.severity === 'overdue' ? 'bg-red-500' : 'bg-brand') : undefined} />
            </div>
        </motion.div>
    );
}
