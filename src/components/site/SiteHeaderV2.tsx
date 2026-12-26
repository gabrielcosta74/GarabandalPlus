"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale } from '../../contexts/LocaleContext';
import { useAuth } from '../../contexts/AuthContext';
import { isActiveMember } from '../../lib/store-discounts';
import { loadCart } from '../../app/loja-online/data';
import { motion, AnimatePresence, useScroll } from 'framer-motion';
import {
  ShoppingBag, ChevronDown, User, LogOut, Check, ShieldCheck, BookOpen, LayoutDashboard, Ticket, Scroll, MessageCircleHeart, Users, Sparkles, Info,
} from 'lucide-react';
import { isCinemaPath, isHomePath, isLibraryPath } from './header-surface';
import { useOnArticleOpening } from './useOnArticleOpening';
import MobileBottomNav from './MobileBottomNav';
import { MobileNavPanel, MobileTopBar, type MobilePanel } from './MobileChrome';
import { CATEGORIES, PUBLIC_NAV_ORDER, localePrefix as prefixFor, type CategoryKey } from '../../lib/cms/categories';
import { getPublicLocaleFromPathname } from '../../lib/locale-routing';
import { isAdminEmail } from '../../lib/admin-emails';
import { localeSwitchHref } from '../../lib/i18n/locale-switch';

/**
 * SiteHeaderV2 — two-tier navigation for the merged content + transactional
 * site (post-Webnode migration). Structure:
 *
 *   Top row (transactional): Peregrinações · Loja · Doar · [Membro CTA] · cart · user · lang
 *   Main row (content):      Sobre · História · Ensinamentos · Mensagens · Testemunhos · Profecias
 *
 * Each content link is a direct anchor to /<slug> on mobile, or a hover
 * dropdown on desktop (mega-menu polish lands in Phase C; Phase A ships a
 * functional dropdown with the category tagline + "Ver tudo" link).
 *
 * Gated: rendered only when the V2 flag is on (env flag or admin-preview
 * cookie). Falls through to V1 SiteHeader otherwise.
 *
 * Gemini: visual styling is intentionally minimal here — restyle freely. Do
 * not change the data/structure of nav links (they're driven by CATEGORIES
 * and t.urls so editing here will desync from CMS).
 */

const ICONS: Record<CategoryKey, typeof Scroll> = {
  historia: Scroll,
  ensinamentos: BookOpen,
  mensagens: MessageCircleHeart,
  testemunhos: Users,
  profecias: Sparkles,
  noticias: Info,
};

type NavHighlights = Record<string, { href: string; items: { title: string; href: string }[] }>;


export default function SiteHeaderV2() {
  const pathname = usePathname();
  const router = useRouter();
  const { t, locale } = useLocale();
  const { user, isMember, memberData, loading, signOut } = useAuth();

  const [mobilePanel, setMobilePanel] = useState<MobilePanel | null>(null);
  const [openDropdown, setOpenDropdown] = useState<CategoryKey | 'content' | null>(null);
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [highlights, setHighlights] = useState<NavHighlights>({});
  const lastScrollY = useRef(0);
  const isHeaderHidden = useRef(false);
  const { scrollY } = useScroll();
  const onArticleOpening = useOnArticleOpening();

  useEffect(() => { setMounted(true); }, []);

  // Mega-menu article links per category (preview-aware via cookie on the API).
  useEffect(() => {
    let active = true;
    fetch(`/api/nav/highlights?locale=${locale}`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((d) => { if (active) setHighlights(d as NavHighlights); })
      .catch(() => { /* nav still works via the category link */ });
    return () => { active = false; };
  }, [locale]);

  useEffect(() => {
    lastScrollY.current = scrollY.get();
    isHeaderHidden.current = false;

    return scrollY.on('change', (latest: number) => {
      setScrolled(latest > 20);
      setPastHero(latest > window.innerHeight - 88);

      const delta = latest - lastScrollY.current;
      lastScrollY.current = latest;

      // Ignore tiny scroll deltas (trackpads can emit many of them) so the
      // header never keeps restarting its transition. It hides while scrolling
      // down past the intro, then reveals immediately and smoothly on a clear
      // upward movement.
      if (latest <= 100) {
        if (isHeaderHidden.current) {
          isHeaderHidden.current = false;
          setHidden(false);
        }
      } else if (delta > 6 && !isHeaderHidden.current) {
        isHeaderHidden.current = true;
        setHidden(true);
      } else if (delta < -6 && isHeaderHidden.current) {
        isHeaderHidden.current = false;
        setHidden(false);
      }
    });
  }, [scrollY]);

  useEffect(() => {
    const refresh = () => {
      try { setCartCount(loadCart().reduce((s, i) => s + i.qty, 0)); } catch { /* noop */ }
    };
    refresh();
    window.addEventListener('cart:updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('cart:updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobilePanel ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobilePanel]);

  const closeMobilePanel = useCallback(() => setMobilePanel(null), []);
  const toggleMobilePanel = useCallback((panel: MobilePanel) => {
    setMobilePanel((current) => (current === panel ? null : panel));
  }, []);

  useEffect(() => { closeMobilePanel(); }, [pathname, closeMobilePanel]);

  const hasMembership = !!memberData?.is_membro;
  const membershipHref = hasMembership ? t.urls.member : t.urls.becomeMember;
  const accountHref = hasMembership ? t.urls.member : user ? t.urls.profile : t.urls.login;
  const accountLabel = user || loading ? t.mobileNav.account : t.mobileNav.signIn;
  // Resolve the section from the URL, not from `locale` (which the i18n layer
  // only ever reports as 'pt' | 'en'). On /es, /fr and /it this used to fall
  // through to '/en', pointing the category menu at the wrong language.
  const navLocale = getPublicLocaleFromPathname(pathname);
  const localePrefix = prefixFor(navLocale);
  // "Sobre o Apostolado" points to the migrated Webnode about page at its
  // original (SEO-preserved) URL, rather than a new /sobre-o-apostolado slug.
  const aboutHref = navLocale === 'en' ? '/en/our-apostolate' : '/apostolado-garabandal';
  const homeHref = locale === 'pt' ? '/' : '/en';

  const handleLogout = async () => {
    await signOut();
    setUserMenuOpen(false);
    setMobilePanel(null);
    router.replace('/');
    router.refresh();
  };

  const isHomePage = isHomePath(pathname);
  // Sobre o hero preto da página inicial a barra é de vidro transparente; quando
  // se chega às secções claras passa à barra branca das outras páginas.
  const heroGlass = isHomePage && !pastHero;
  // Página de detalhe da peregrinação (PT e EN): versão escura e minimalista,
  // totalmente transparente no topo e em vidro escuro depois do scroll.
  const isCinemaPage = isCinemaPath(pathname) || isLibraryPath(pathname);
  // Num artigo a barra só é escura por cima da fotografia; na folha branca volta à normal.
  const cinema = heroGlass || isCinemaPage || onArticleOpening;
  // A página «Garabandal» existe em português e inglês; nos outros idiomas fica o menu dos temas.
  const hasLibrary = navLocale === 'pt' || navLocale === 'en';
  const contentActive = openDropdown === 'content' || pathname === t.urls.library;
  const contentPill = `cursor-pointer px-3.5 xl:px-4 py-2.5 rounded-full flex items-center gap-1.5 transition-colors duration-200 ${cinema ? (contentActive ? 'bg-white/10 text-white' : 'text-white/75 hover:text-white hover:bg-white/10') : contentActive ? 'bg-slate-100 text-garabandal-dark' : 'text-slate-700 hover:text-garabandal-dark hover:bg-slate-100/80'}`;

  // Shared styling for the circular cart and mobile-menu action buttons.
  // Dark text/icons on every state — the bar always sits on a light (glass) fill.
  const circleBtn = cinema
    ? 'bg-white/10 hover:bg-white/20 text-white border border-white/15 backdrop-blur-md'
    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-garabandal-dark border border-slate-200 shadow-sm';

  return (
    <>
      <header
        className={`fixed left-0 right-0 z-[100] hidden lg:block will-change-transform transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] top-2 [&_a]:cursor-pointer [&_button]:cursor-pointer [body[data-modal-open]_&]:pointer-events-none [body[data-modal-open]_&]:opacity-0 ${hidden ? '-translate-y-[150%]' : 'translate-y-0'}`}
      >
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
          <div
            className={`flex items-center justify-between transition-all duration-500 ease-in-out rounded-[2rem] ${cinema ? 'h-16' : 'h-[4.5rem]'} px-4 sm:px-6 ${scrolled ? 'py-1' : 'py-2'} ${heroGlass ? 'border border-white/[0.14] bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_40px_-20px_rgba(0,0,0,0.6)] backdrop-blur-xl backdrop-saturate-150' : cinema ? (scrolled ? 'bg-[rgb(12_12_12/0.55)] backdrop-blur-xl border border-white/10 shadow-[0_12px_40px_rgb(0,0,0,0.35)]' : 'bg-transparent border border-transparent shadow-none') : 'bg-white/90 backdrop-blur-xl shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-slate-200/50'}`}
          >
            {/* 1. Navigation (Desktop). "Início" is the first pill, same style as the rest. */}
            <nav className="hidden lg:flex items-center justify-start flex-1 gap-0.5 xl:gap-1">
              <NavPill href={homeHref} label={locale === 'pt' ? 'Início' : 'Home'} active={pathname === '/' || pathname === '/en'} cinema={cinema} />
              <NavPill href={aboutHref} label={locale === 'pt' ? 'Apostolado' : 'Apostolate'} active={pathname === aboutHref} cinema={cinema} />

              {/* Mega Dropdown for Content Categories */}
              <div
                className="relative h-full flex items-center"
                onMouseEnter={() => setOpenDropdown('content')}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                {hasLibrary ? (
                  <Link href={t.urls.library} onClick={() => setOpenDropdown(null)} aria-current={pathname === t.urls.library ? 'page' : undefined} className={contentPill}>
                    <span className={`${cinema ? 'text-[14px] xl:text-[15px]' : 'text-[15px] xl:text-base'} font-medium`}>Garabandal</span>
                    <ChevronDown size={14} aria-hidden="true" className={`transition-transform duration-300 opacity-50 ${openDropdown === 'content' ? 'rotate-180' : ''}`} />
                  </Link>
                ) : (
                <button className={contentPill}>
                  {/* Text sizing lives on a span: the unlayered `button { font: inherit }` in globals.css beats utilities on the button itself. Keep in sync with NavPill. */}
                  <span className={`${cinema ? 'text-[14px] xl:text-[15px]' : 'text-[15px] xl:text-base'} font-medium`}>{locale === 'pt' ? 'História' : 'The Message'}</span>
                  <ChevronDown size={14} className={`transition-transform duration-300 opacity-50 ${openDropdown === 'content' ? 'rotate-180' : ''}`} />
                </button>
                )}

                <AnimatePresence>
                  {openDropdown === 'content' && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.98 }}
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                      className="absolute top-full left-0 pt-4 z-50 origin-top-left"
                    >
                      <div className="w-[600px] xl:w-[650px] bg-white rounded-[2rem] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)] border border-slate-100 p-6 grid grid-cols-2 gap-x-6 gap-y-3 relative">
                        {/* Little triangle pointer, centred under the menu button */}
                        <div className="absolute -top-2 left-14 -translate-x-1/2 w-4 h-4 bg-white border-t border-l border-slate-100 rotate-45" />

                        {PUBLIC_NAV_ORDER.map(key => {
                          const meta = CATEGORIES[key][navLocale];
                          const href = `${localePrefix}/${meta.slug}`;
                          const Icon = ICONS[key];
                          return (
                            <Link key={key} href={href} className="flex items-start gap-4 p-4 rounded-2xl hover:bg-slate-50 transition-colors group/item relative z-10">
                              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-500 group-hover/item:bg-brand-50 group-hover/item:text-brand-700 transition-colors shrink-0 shadow-sm">
                                <Icon size={20} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-base font-bold text-garabandal-dark mb-1">{meta.label}</p>
                                <p className="text-[13px] text-slate-500 line-clamp-2 leading-relaxed">{meta.tagline}</p>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <NavPill href={t.urls.pilgrimages} label={t.nav.pilgrimages} active={pathname === t.urls.pilgrimages} cinema={cinema} />
              <NavPill href={t.urls.store} label={t.nav.store} active={pathname === t.urls.store} cinema={cinema} />
              <NavPill href={t.urls.donations} label={t.nav.donations} active={pathname === t.urls.donations} cinema={cinema} />

              {/* Primary call to action, always blue with a slow shimmer + glow (see .btn-member in globals.css). */}
              <Link href={membershipHref} className={cinema && !heroGlass ? 'ml-2 px-4 xl:px-5 py-2 rounded-full border border-white/25 text-[14px] xl:text-[15px] font-medium whitespace-nowrap text-white transition-colors hover:bg-white/10 hover:border-white/40' : 'btn-member ml-2 px-5 xl:px-6 py-2.5 rounded-full text-[15px] xl:text-base font-semibold whitespace-nowrap text-white'}>
                <span>{hasMembership ? t.nav.memberArea : t.nav.becomeMember}</span>
              </Link>
            </nav>

            {/* 3. Actions (Right side) */}
            <div className="flex items-center gap-4 xl:gap-5">
              {/* Language — intentionally text-only, with the active language checked in a compact menu. */}
              <div className="relative hidden sm:block">
                {languageMenuOpen && <button aria-label="Close language menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setLanguageMenuOpen(false)} />}
                <button
                  type="button"
                  onClick={() => setLanguageMenuOpen((open) => !open)}
                  className={`relative z-50 inline-flex cursor-pointer items-center py-2 text-[13px] font-semibold transition-colors duration-200 ${cinema ? 'text-white/85 hover:text-white' : 'text-slate-900 hover:text-brand-700'} focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-brand/30`}
                  aria-label="Change language"
                  aria-expanded={languageMenuOpen}
                  aria-haspopup="menu"
                >
                  <span>{locale === 'pt' ? 'PT' : 'EN'}</span>
                  <ChevronDown size={13} strokeWidth={2.25} className={`${cinema ? 'text-white/70' : 'text-slate-700'} transition-transform duration-200 ${languageMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                <AnimatePresence>
                  {languageMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      role="menu"
                      className="absolute right-0 top-full z-50 mt-3 w-40 overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 p-1.5 shadow-[0_16px_38px_rgba(15,23,42,0.14)] backdrop-blur-xl"
                    >
                      {[
                        { code: 'pt' as const, label: 'Português' },
                        { code: 'en' as const, label: 'English' },
                      ].map((option) => {
                        const selected = locale === option.code;
                        return (
                          <button
                            key={option.code}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selected}
                            onClick={() => {
                              setLanguageMenuOpen(false);
                              if (!selected) router.push(localeSwitchHref(pathname, option.code));
                            }}
                            className={`flex h-10 w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-sm font-medium transition-colors ${selected ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'}`}
                          >
                            <span>{option.label}</span>
                            {selected && <Check size={16} strokeWidth={2.5} aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Cart */}
              <Link href={t.urls.checkout} aria-label={t.nav.cart.label} className={`relative flex items-center justify-center w-11 h-11 rounded-full transition-all ${circleBtn}`}>
                <ShoppingBag size={20} />
                {cartCount > 0 && (
                  <span className={`absolute -top-1 -right-1 w-5 h-5 rounded-full bg-brand text-white text-[10px] font-bold flex items-center justify-center shadow-sm ${cinema ? '' : 'ring-2 ring-white'}`}>
                    {cartCount}
                  </span>
                )}
              </Link>

              {/* User/Auth */}
              {mounted && !loading && (
                user ? (
                  <UserPill user={user} memberData={memberData} isMember={isMember} open={userMenuOpen} setOpen={setUserMenuOpen} t={t} onLogout={handleLogout} cinema={cinema} />
                ) : (
                  <div className="hidden lg:flex items-center gap-2">
                    <Link href={t.urls.login} className={`px-4 xl:px-5 py-2.5 rounded-full font-medium whitespace-nowrap transition-colors ${cinema ? 'text-[14px] xl:text-[15px] text-white/80 hover:text-white hover:bg-white/10' : 'text-[15px] xl:text-base text-slate-700 hover:text-garabandal-dark hover:bg-slate-50'}`}>
                      {t.nav.signIn}
                    </Link>
                    <Link href={t.urls.register} className={heroGlass ? 'hidden xl:inline-flex px-5 py-2 rounded-full text-[15px] font-medium whitespace-nowrap border border-white/25 text-white transition-colors hover:border-white/40 hover:bg-white/10' : cinema ? 'hidden' : 'hidden xl:inline-flex px-6 py-2.5 rounded-full text-base font-semibold whitespace-nowrap border border-slate-300 text-garabandal-dark hover:border-garabandal-dark hover:bg-slate-50 transition-colors'}>
                      {t.nav.createAccount}
                    </Link>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </header>

      <MobileTopBar
        accountHref={accountHref}
        accountLabel={accountLabel}
        showJoin={!hasMembership}
        cartCount={mounted ? cartCount : 0}
        overlay={isHomePage || isCinemaPage}
        dark={cinema && !mobilePanel}
        scrolled={scrolled}
        panelOpen={!!mobilePanel}
        onNavigate={closeMobilePanel}
      />

      {mobilePanel && (
        <MobileNavPanel
          panel={mobilePanel}
          onClose={closeMobilePanel}
          navLocale={navLocale}
          aboutHref={aboutHref}
          pathname={pathname}
          isAuthenticated={!!user}
          hasMembership={hasMembership}
          onLogout={handleLogout}
          onLocale={(code) => {
            closeMobilePanel();
            if (code !== locale) router.push(localeSwitchHref(pathname, code));
          }}
        />
      )}

      <MobileBottomNav panel={mobilePanel} onTogglePanel={toggleMobilePanel} onNavigate={closeMobilePanel} />
    </>
  );
}

function NavPill({
  href, label, active, cinema = false,
}: { href: string; label: string; active: boolean; cinema?: boolean }) {
  const tone = cinema
    ? `text-[14px] xl:text-[15px] ${active ? 'bg-white/10 text-white' : 'text-white/75 hover:text-white hover:bg-white/10'}`
    : `text-[15px] xl:text-base ${active ? 'bg-slate-100 text-garabandal-dark' : 'text-slate-700 hover:text-garabandal-dark hover:bg-slate-100/80'}`;
  return (
    <Link
      href={href}
      className={`px-3.5 xl:px-4 py-2.5 rounded-full font-medium inline-flex items-center transition-colors duration-200 ${tone}`}
    >
      {label}
    </Link>
  );
}

function UserPill({
  user, memberData, isMember, open, setOpen, t, onLogout, cinema = false,
}: any) {
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`group flex h-11 min-w-[76px] cursor-pointer items-center justify-between gap-2 rounded-full py-1.5 pl-1.5 pr-3 transition-all duration-200 active:scale-[0.98] ${cinema ? 'border border-white/15 bg-white/10 text-white backdrop-blur-md hover:bg-white/20' : 'border border-slate-200/90 bg-white text-slate-700 shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:-translate-y-px hover:border-brand-200 hover:shadow-[0_8px_20px_rgba(53,99,233,0.14)] active:translate-y-0'}`}
      >
        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 font-sans text-sm font-bold text-garabandal-dark ring-1 ring-slate-200/80 ring-offset-1 ring-offset-white transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
          {memberData?.avatar_url ? (
            <img src={memberData.avatar_url} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110" />
          ) : (
            user.email?.[0]?.toUpperCase()
          )}
        </span>
        <ChevronDown size={15} strokeWidth={2.25} className={`shrink-0 ${cinema ? 'text-white/70' : 'text-slate-500'} transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute top-full right-0 mt-3 min-w-[260px] bg-white rounded-3xl p-3 shadow-2xl border border-slate-100 z-50 origin-top-right"
            >
              <div className="px-3 py-2 mb-2">
                <p className="text-sm font-bold text-garabandal-dark truncate">{memberData?.nome || user.email?.split('@')[0]}</p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
              </div>
              <Link href={t.urls.profile} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-garabandal-dark transition-colors">
                <User size={16} className="opacity-70" /> {t.nav.userMenu.myProfile}
              </Link>
              <Link href={t.urls.myRegistrations} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-garabandal-dark transition-colors">
                <Ticket size={16} className="opacity-70" /> {t.nav.userMenu.myRegistrations}
              </Link>
              <Link href={t.urls.orders} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-garabandal-dark transition-colors">
                <ShoppingBag size={16} className="opacity-70" /> {t.nav.userMenu.myPurchases}
              </Link>
              {(isMember || !!memberData?.numero_socio) && (
                <Link
                  href={t.urls.memberQuota}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold transition-colors mt-1 ${isActiveMember(memberData) ? 'bg-brand-50 text-brand-700' : 'bg-red-50 text-red-700 hover:bg-red-100'}`}
                >
                  <ShieldCheck size={16} className="opacity-70" /> {t.nav.userMenu.manageQuota}
                </Link>
              )}
              {isMember && (
                <Link href={t.urls.member} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-garabandal-dark transition-colors mt-1">
                  <LayoutDashboard size={16} className="opacity-70" /> {t.nav.memberArea}
                </Link>
              )}
              {isAdminEmail(user.email) && (
                <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-bold text-red-600 bg-red-50 hover:bg-red-100 transition-colors mt-1">
                  <ShieldCheck size={16} className="opacity-80" /> {t.nav.userMenu.adminPanel}
                </Link>
              )}
              <div className="border-t border-slate-100 my-2" />
              <button
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-bold text-red-600 hover:bg-red-50 transition-colors text-left"
              >
                <LogOut size={16} /> {t.nav.userMenu.signOut}
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
