'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight, ShoppingBag, User, X } from 'lucide-react';
import { useSiteLocale } from '../../contexts/LocaleContext';
import { CATEGORIES, localePrefix, type CategoryKey, type PublicLocale } from '../../lib/cms/categories';
import { trackSiteEvent } from '../../lib/site-tracker';
import { cn } from '../../lib/utils';
import { usePilgrimagePaymentAlerts } from '../../contexts/PilgrimagePaymentAlertsContext';
import MobileAccountCard, { AccountPhoto, MobileAppRow, type MenuMember } from './MobileAccountCard';
import MobilePilgrimagePaymentCard from './MobilePilgrimagePaymentCard';

export type MobilePanel = 'garabandal' | 'menu';

const IMG = '/images/garabandal';

// `focus` é o ponto da fotografia que tem de ficar visível no recorte.
const THEME_IMAGES: Record<CategoryKey, { src: string; focus: string }> = {
  historia: { src: `${IMG}/historia.webp`, focus: 'object-[50%_30%]' },
  mensagens: { src: `${IMG}/mensagens.webp`, focus: 'object-[55%_50%]' },
  profecias: { src: `${IMG}/pinheiros.webp`, focus: 'object-center' },
  testemunhos: { src: `${IMG}/testemunhos.webp`, focus: 'object-[50%_20%]' },
  ensinamentos: { src: `${IMG}/ensinamentos.webp`, focus: 'object-[40%_20%]' },
  noticias: { src: `${IMG}/aldeia.webp`, focus: 'object-center' },
};

// A História abre o painel; os outros temas vêm em pares.
const THEME_ORDER: CategoryKey[] = ['mensagens', 'profecias', 'testemunhos', 'ensinamentos'];

// As páginas mais lidas do site (visitantes de novembro e dezembro de 2026).
const MOST_READ: Partial<Record<PublicLocale, { title: string; href: string; image: string }[]>> = {
  pt: [
    { title: 'Conchita González', href: '/conchita-gonzalez', image: `${IMG}/conchita.webp` },
    { title: 'As quatro videntes nos dias de hoje', href: '/as-quatro-videntes-nos-dias-de-hoje', image: `${IMG}/quatro-videntes.webp` },
    { title: 'As mensagens de 1961 e 1965', href: '/as-mensagens', image: `${IMG}/aldeia.webp` },
  ],
  en: [
    { title: 'Conchita González', href: '/en/conchita-gonzalez', image: `${IMG}/conchita.webp` },
    { title: 'The four visionaries today', href: '/en/as-quatro-videntes-nos-dias-de-hoje', image: `${IMG}/quatro-videntes.webp` },
    { title: 'The messages of 1961 and 1965', href: '/en/the-messages', image: `${IMG}/aldeia.webp` },
  ],
  es: [
    { title: 'Las cuatro videntes hoy', href: '/es/as-quatro-videntes-nos-dias-de-hoje', image: `${IMG}/quatro-videntes.webp` },
    { title: 'Los mensajes de 1961 y 1965', href: '/es/as-mensagens', image: `${IMG}/aldeia.webp` },
  ],
};

export const trackMobileNav = (area: 'top' | 'bottom' | MobilePanel, target: string) =>
  trackSiteEvent('mobile_nav_clicked', { area, target });

/** Topo do telemóvel: Loja (ou Carrinho), «Ser membro» para quem ainda não é, e conta. Fica sempre visível, ao contrário da barra de baixo. */
export function MobileTopBar({
  accountHref, accountLabel, account, showJoin, cartCount, overlay, dark, scrolled, panelOpen, onNavigate,
}: {
  accountHref: string;
  accountLabel: string;
  /** Quem tem sessão vê a sua foto, ou a inicial. */
  account: { photo?: string | null; initial: string } | null;
  showJoin: boolean;
  cartCount: number;
  /** A página começa com uma imagem a todo o ecrã: a barra fica por cima dela. */
  overlay: boolean;
  dark: boolean;
  scrolled: boolean;
  panelOpen: boolean;
  onNavigate: () => void;
}) {
  const { t, locale } = useSiteLocale();
  const { alerts, primaryAlert } = usePilgrimagePaymentAlerts();
  // Quem tem um pagamento em aberto vê «Pagamentos» no lugar de «Ser membro».
  const paymentHref = primaryAlert && (alerts.length === 1 ? primaryAlert.paymentUrl : t.urls.myRegistrations);
  const hasCart = cartCount > 0;
  const cartLabel = locale === 'es' ? 'Cesta' : locale === 'en' ? 'Cart' : 'Carrinho';
  const action = cn(
    'flex h-11 items-center gap-1.5 rounded-full px-3 max-[359px]:px-2 text-base font-medium whitespace-nowrap transition-colors touch-manipulation',
    dark ? 'text-white active:bg-white/15' : 'text-ink active:bg-slate-100',
  );

  return (
    <>
      {!overlay && <div aria-hidden="true" className="h-[calc(3.5rem+env(safe-area-inset-top,0px))] lg:hidden [body:has([data-article-opening])_&]:hidden" />}
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-[100] border-b pt-[env(safe-area-inset-top,0px)] transition-[background-color,border-color] duration-300 ease-out lg:hidden [body[data-modal-open]_&]:pointer-events-none [body[data-modal-open]_&]:opacity-0',
          dark
            ? (scrolled ? 'border-white/10 bg-[#080808]/80 backdrop-blur-xl' : 'border-transparent bg-transparent')
            : panelOpen ? 'border-slate-200 bg-white' : 'border-slate-200/80 bg-white/95 backdrop-blur-xl',
        )}
      >
        <div className="flex h-14 items-center justify-between px-2">
          <Link
            href={hasCart ? t.urls.checkout : t.urls.store}
            onClick={() => { trackMobileNav('top', hasCart ? 'cart' : 'store'); onNavigate(); }}
            className={action}
          >
            <ShoppingBag size={20} aria-hidden="true" className={cn(!(hasCart && paymentHref) && 'max-[359px]:hidden')} />
            {/* Com «Pagamentos» ao lado não cabe a palavra: fica o saco e o número. */}
            {hasCart ? (paymentHref ? <><span className="sr-only">{cartLabel}</span>({cartCount})</> : `${cartLabel} (${cartCount})`) : t.nav.store}
          </Link>
          {(paymentHref || showJoin) && (
            <Link
              href={paymentHref || t.urls.becomeMember}
              onClick={() => { trackMobileNav('top', paymentHref ? 'payments' : 'membership'); onNavigate(); }}
              className={cn(
                'flex h-10 items-center rounded-full px-4 max-[359px]:px-3 text-base font-medium whitespace-nowrap transition-colors touch-manipulation',
                paymentHref
                  ? (dark ? 'bg-white text-ink active:bg-white/85' : 'bg-ink text-white active:bg-ink/85')
                  : (dark ? 'border border-white/30 text-white active:bg-white/15' : 'bg-brand-50 text-brand-700 active:bg-brand/15'),
              )}
            >
              {paymentHref ? (locale === 'es' ? 'Pagos' : locale === 'en' ? 'Payments' : 'Pagamentos') : (locale === 'es' ? 'Únete' : locale === 'en' ? 'Join' : 'Ser membro')}
            </Link>
          )}
          <Link href={accountHref} onClick={() => { trackMobileNav('top', 'account'); onNavigate(); }} className={action}>
            {account
              ? <AccountPhoto {...account} className="size-7 text-[13px]" />
              : <User size={20} aria-hidden="true" className="max-[359px]:hidden" />}
            {accountLabel}
          </Link>
        </div>
      </header>
    </>
  );
}

const ROW = 'flex min-h-[3.75rem] w-full items-center justify-between gap-4 text-left text-lg font-medium active:opacity-60';

function Row({ href, onClick, active = false, children }: { href: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <Link href={href} onClick={onClick} aria-current={active ? 'page' : undefined} className={cn(ROW, active ? 'text-brand' : 'text-ink')}>
      {children}
      <ChevronRight size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
    </Link>
  );
}

/** Cartão com fotografia e título por cima; usado nos dois painéis. */
function PhotoCard({ href, src, focus, title, text, onClick, active = false, large = false }: { href: string; src: string; focus: string; title: string; text?: string; onClick: () => void; active?: boolean; large?: boolean }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn('relative isolate flex items-end overflow-hidden rounded-2xl bg-ink text-white transition-transform duration-200 active:scale-[0.985] motion-reduce:transition-none', large ? 'aspect-[16/10] p-5' : 'aspect-[4/5] p-4')}
    >
      <Image src={src} alt="" fill loading="eager" sizes={large ? '(max-width: 1023px) 100vw' : '(max-width: 1023px) 50vw'} className={cn('-z-20 object-cover', focus)} />
      <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
      <span className="block">
        <span className={cn('block font-semibold tracking-[-0.025em]', large ? 'text-[28px] leading-tight' : 'text-xl leading-tight')}>{title}</span>
        {text && <span className="mt-1 line-clamp-2 block text-[15px] leading-snug text-white/85">{text}</span>}
      </span>
    </Link>
  );
}

/** A loja mostra-se pelos livros: as capas verdadeiras, a sair pela base do cartão. */
function StoreCard({ href, title, text, onClick }: { href: string; title: string; text: string; onClick: () => void }) {
  return (
    <Link href={href} onClick={onClick} className="relative isolate flex h-44 items-end overflow-hidden rounded-2xl bg-ink p-5 text-white transition-transform duration-200 active:scale-[0.985] motion-reduce:transition-none">
      <span aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 w-1/2">
        <Image src="/images/menu/livro-diario.webp" alt="" width={360} height={575} loading="eager" sizes="104px" className="absolute right-[5.25rem] top-10 w-[6.5rem] -rotate-6 rounded-[3px] shadow-xl max-[359px]:hidden" />
        <Image src="/images/menu/livro-garabandal.webp" alt="" width={360} height={548} loading="eager" sizes="116px" className="absolute right-4 top-6 w-[7.25rem] rotate-3 rounded-[3px] shadow-2xl" />
      </span>
      <span className="block w-[46%]">
        <span className="block text-[28px] font-semibold leading-tight tracking-[-0.025em]">{title}</span>
        <span className="mt-1 block text-[15px] leading-snug text-white/80">{text}</span>
      </span>
    </Link>
  );
}

function ThemeCard({ theme, navLocale, pathname, onClick, large = false }: { theme: CategoryKey; navLocale: PublicLocale; pathname: string | null; onClick: () => void; large?: boolean }) {
  const meta = CATEGORIES[theme][navLocale];
  const href = `${localePrefix(navLocale)}/${meta.slug}`;
  const image = THEME_IMAGES[theme];
  return (
    <PhotoCard href={href} src={image.src} focus={image.focus} title={meta.label} text={large ? meta.tagline.split(' — ')[0].replace(/\.$/, '') : undefined} onClick={onClick} active={pathname === href} large={large} />
  );
}

/** Painel entre o topo e a barra de baixo, que continuam visíveis e a funcionar. */
export function MobileNavPanel({
  panel, onClose, navLocale, aboutHref, pathname, user, member, onLogout, onLocale,
}: {
  panel: MobilePanel;
  onClose: () => void;
  navLocale: PublicLocale;
  aboutHref: string;
  pathname: string | null;
  user: { email?: string | null } | null;
  member: MenuMember | null;
  onLogout: () => void;
  onLocale: (code: 'pt' | 'en' | 'es') => void;
}) {
  const { t, locale } = useSiteLocale();
  const isEn = locale === 'en';
  const isAuthenticated = !!user;
  const { primaryAlert } = usePilgrimagePaymentAlerts();
  const hasMembership = !!member?.is_membro;
  const title = panel === 'garabandal' ? 'Garabandal' : t.mobileNav.menu;
  const panelRef = useRef<HTMLDivElement>(null);
  const pick = (target: string) => () => { trackMobileNav(panel, target); onClose(); };
  const mostRead = MOST_READ[navLocale] ?? [];

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
    panelRef.current?.scrollTo(0, 0);
  }, [panel]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const goToContact = () => {
    trackMobileNav('menu', 'contact');
    onClose();
    // Depois de o painel fechar, a página volta a poder deslizar.
    window.setTimeout(() => document.getElementById('site-contact')?.scrollIntoView({ block: 'center' }), 60);
  };

  return (
    <div
      ref={panelRef}
      id="mobile-nav-panel"
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,16px))] top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-[95] overflow-y-auto overscroll-contain bg-white px-5 pb-8 pt-4 outline-none lg:hidden"
    >
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[26px] font-semibold tracking-[-0.03em] text-ink">{title}</p>
        <button type="button" onClick={onClose} aria-label={locale === 'es' ? 'Cerrar' : isEn ? 'Close' : 'Fechar'} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-slate-600 active:bg-slate-100">
          <X size={22} aria-hidden="true" />
        </button>
      </div>

      {panel === 'garabandal' ? (
        <nav aria-label="Garabandal">
          <ThemeCard theme="historia" navLocale={navLocale} pathname={pathname} onClick={pick('historia')} large />
          <div className="mt-3 grid grid-cols-2 gap-3">
            {THEME_ORDER.map((key) => <ThemeCard key={key} theme={key} navLocale={navLocale} pathname={pathname} onClick={pick(key)} />)}
          </div>
          {mostRead.length > 0 && (
            <section aria-labelledby="mobile-most-read" className="mt-9">
              <h2 id="mobile-most-read" className="mb-2 text-xl font-semibold tracking-[-0.02em] text-ink">{isEn ? 'Most read' : navLocale === 'es' ? 'Lo más leído' : 'Mais lidos'}</h2>
              {mostRead.map((item) => (
                <Link key={item.href} href={item.href} onClick={pick(item.href)} aria-current={pathname === item.href ? 'page' : undefined} className="flex items-center gap-4 border-b border-slate-200/80 py-3 last:border-b-0 active:bg-slate-50">
                  <span className="relative h-[4.5rem] w-[4.5rem] shrink-0 overflow-hidden rounded-xl bg-slate-200">
                    <Image src={item.image} alt="" fill sizes="72px" className="object-cover" />
                  </span>
                  <span className="text-[17px] font-medium leading-snug text-ink text-balance">{item.title}</span>
                </Link>
              ))}
            </section>
          )}
        </nav>
      ) : (
        <nav aria-label={t.mobileNav.menu}>
          <MobileAccountCard isEn={isEn} pathname={pathname} user={user} member={member} onPick={(target) => pick(target)()} />
          <MobileAppRow isEn={isEn} onPick={pick('app')} />
          {/* Sem nada em aberto, basta a linha «As tuas peregrinações». */}
          {isAuthenticated && primaryAlert && (
            <MobilePilgrimagePaymentCard href={t.urls.myRegistrations} isAuthenticated isEnglish={isEn} isActive={pathname === t.urls.myRegistrations} onClick={pick('registrations')} />
          )}
          <StoreCard href={t.urls.store} title={t.nav.store} text={locale === 'es' ? 'Libros sobre Garabandal' : isEn ? 'Books about Garabandal' : 'Livros sobre Garabandal'} onClick={pick('store')} />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <PhotoCard
              href={hasMembership ? t.urls.member : t.urls.becomeMember}
              src="/images/menu/grupo-pinheiros.webp"
              focus="object-center"
              title={hasMembership ? t.nav.memberArea : locale === 'es' ? 'Hazte miembro' : isEn ? 'Become a member' : 'Ser membro'}
              onClick={pick('membership')}
            />
            <PhotoCard href={t.urls.intentions} src="/images/menu/oracao.webp" focus="object-[50%_35%]" title={locale === 'es' ? 'Pide una oración' : isEn ? 'Request a prayer' : 'Pedir oração'} onClick={pick('intentions')} />
          </div>
          <div className="mt-6 divide-y divide-slate-200/80">
            {isAuthenticated ? (
              <>
                <Row href={t.urls.myRegistrations} onClick={pick('registrations')} active={pathname === t.urls.myRegistrations}>{isEn ? 'Your pilgrimages' : 'As tuas peregrinações'}</Row>
                <Row href={t.urls.orders} onClick={pick('orders')} active={pathname === t.urls.orders}>{isEn ? 'Your purchases' : 'As tuas compras'}</Row>
              </>
            ) : (
              <Row href={t.urls.register} onClick={pick('register')}>{locale === 'es' ? 'Crear cuenta' : isEn ? 'Create account' : 'Criar conta'}</Row>
            )}
            <Row href={aboutHref} onClick={pick('about')} active={pathname === aboutHref}>{locale === 'es' ? 'Sobre el Apostolado' : isEn ? 'About the Apostolate' : 'Sobre o Apostolado'}</Row>
            <button type="button" onClick={goToContact} className={cn(ROW, 'text-ink')}>
              <span className="text-lg font-medium">{locale === 'es' ? 'Contacto' : isEn ? 'Contact' : 'Contactos'}</span>
              <ChevronRight size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-6 flex items-center justify-between gap-4">
            <div className="flex rounded-full bg-slate-100 p-1" role="group" aria-label={isEn ? 'Language' : 'Idioma'}>
              {([['pt', 'Português'], ['en', 'English'], ['es', 'Español']] as const).map(([code, label]) => (
                <button key={code} type="button" aria-pressed={locale === code} onClick={() => { trackMobileNav('menu', `language_${code}`); onLocale(code); }} className={cn('h-11 rounded-full px-3 transition-colors', locale === code ? 'bg-white text-ink shadow-sm' : 'text-slate-600')}>
                  <span className="text-[15px] font-medium">{label}</span>
                </button>
              ))}
            </div>
            {isAuthenticated && (
              <button type="button" onClick={onLogout} className="h-11 px-2 text-slate-600 active:opacity-60">
                <span className="text-[15px] font-medium">{t.nav.userMenu.signOut}</span>
              </button>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
