"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useSiteLocale } from '../../contexts/LocaleContext';
import {
  COOKIE_CONSENT_OPEN_EVENT,
  createCookieConsentPreferences,
  readCookieConsent,
  saveCookieConsent,
  syncAnalyticsConsentCookie,
} from '../../lib/cookie-consent';

const copyByLocale = {
  pt: {
    title: 'A sua privacidade',
    settingsTitle: 'Escolher cookies',
    intro:
      'Usamos cookies necessários para segurança e pagamentos. Os analíticos, que nos ajudam a melhorar o site, só com o seu consentimento. Sem publicidade.',
    necessary: 'Necessários',
    analytics: 'Analíticos',
    necessaryDescription: 'Mantêm a sessão e permitem compras, doações e inscrições.',
    analyticsDescription: 'Ajudam-nos a perceber que páginas são úteis.',
    accept: 'Aceitar',
    reject: 'Rejeitar',
    customize: 'Escolher',
    save: 'Guardar escolha',
    back: 'Voltar',
    close: 'Fechar',
    policy: 'Política de Cookies',
    alwaysActive: 'Sempre ativos',
    cookiesHref: '/cookies',
  },
  es: {
    title: 'Tu privacidad', settingsTitle: 'Configurar cookies',
    intro: 'Usamos cookies necesarias para la seguridad y los pagos. Las cookies de análisis nos ayudan a mejorar la web y solo se activan con tu consentimiento. No usamos cookies publicitarias.',
    necessary: 'Necesarias', analytics: 'De análisis',
    necessaryDescription: 'Mantienen tu sesión abierta y permiten realizar compras, donativos e inscripciones.',
    analyticsDescription: 'Nos ayudan a saber qué páginas te resultan útiles.',
    accept: 'Aceptar', reject: 'Rechazar', customize: 'Configurar', save: 'Guardar preferencias',
    back: 'Volver', close: 'Cerrar', policy: 'Política de cookies (en portugués)',
    alwaysActive: 'Siempre activas', cookiesHref: '/cookies',
  },
  en: {
    title: 'Your privacy',
    settingsTitle: 'Choose cookies',
    intro:
      'We use necessary cookies for security and payments. Analytics cookies, which help us improve the site, only run with your consent. No advertising.',
    necessary: 'Necessary',
    analytics: 'Analytics',
    necessaryDescription: 'Keep you signed in and enable purchases, donations and registrations.',
    analyticsDescription: 'Help us understand which pages are useful.',
    accept: 'Accept',
    reject: 'Reject',
    customize: 'Choose',
    save: 'Save choice',
    back: 'Back',
    close: 'Close',
    policy: 'Cookie Policy',
    alwaysActive: 'Always on',
    cookiesHref: '/en/cookies',
  },
} as const;

const buttonBase =
  'inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-full px-5 text-[15px] font-semibold transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2';
const primaryButton = `${buttonBase} bg-brand text-white hover:bg-brand-700`;
// Rejeitar tem o mesmo tamanho e destaque próximo de Aceitar: a escolha é livre.
const secondaryButton = `${buttonBase} bg-brand-50 text-brand-700 hover:bg-brand-200`;
const textLink =
  'inline-flex min-h-[44px] cursor-pointer items-center !text-sm !font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-900 focus:outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-brand';

export default function CookieConsentBanner() {
  const { locale } = useSiteLocale();
  const copy = copyByLocale[locale];
  // Starts visible so the banner is in the SSR HTML and paints at FCP (mobile
  // LCP fix). Visitors with stored consent never see it: an inline <head>
  // script hides it pre-paint via html.cc-done, then this effect unmounts it.
  const [isVisible, setIsVisible] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  // Reaberto no rodapé por quem já escolheu: pode fechar sem mudar nada.
  const [canClose, setCanClose] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Nao ha cookies de marketing ou rastreio no site, por isso nao ha nada a consentir.
  // O campo continua a ser guardado como false para compatibilidade com consentimentos antigos.
  const marketing = false;

  useEffect(() => {
    const existing = readCookieConsent();
    if (existing) {
      syncAnalyticsConsentCookie(existing);
      setAnalytics(existing.analytics);
      setIsVisible(false);
    }
  }, []);

  useEffect(() => {
    const openPreferences = () => {
      const existing = readCookieConsent();
      setAnalytics(existing?.analytics === true);
      // Undo the pre-paint hide from the inline <head> script, otherwise the
      // reopened banner would stay display:none for consented visitors.
      document.documentElement.classList.remove('cc-done');
      setCanClose(existing !== null);
      setShowSettings(true);
      setIsVisible(true);
      window.requestAnimationFrame(() => titleRef.current?.focus());
    };

    window.addEventListener(COOKIE_CONSENT_OPEN_EVENT, openPreferences);
    return () => window.removeEventListener(COOKIE_CONSENT_OPEN_EVENT, openPreferences);
  }, []);

  const commit = (nextAnalytics: boolean, nextMarketing: boolean) => {
    saveCookieConsent(createCookieConsentPreferences({ analytics: nextAnalytics, marketing: nextMarketing }));
    setAnalytics(nextAnalytics);
    setCanClose(false);
    setShowSettings(false);
    setIsVisible(false);
  };

  const close = () => {
    setShowSettings(false);
    setIsVisible(false);
  };

  const toggleSettings = (open: boolean) => {
    setShowSettings(open);
    window.requestAnimationFrame(() => titleRef.current?.focus());
  };

  if (!isVisible) return null;

  return (
    <div
      id="cookie-consent"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[100000000] px-3 pb-[max(.75rem,env(safe-area-inset-bottom))] font-sans sm:left-auto sm:right-6 sm:w-[420px] sm:px-0 sm:pb-6"
      role="region"
      aria-label="Cookies"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && canClose) close();
      }}
    >
      {/* Os botões flutuantes de conversa esperam que o aviso saia, para não o taparem. */}
      <style>{'html:not(.cc-done) .yields-to-cookies{display:none}'}</style>
      <div className="pointer-events-auto max-h-[calc(100svh-1.5rem)] overflow-y-auto rounded-3xl bg-white p-5 text-slate-900 shadow-[0_24px_60px_-16px_rgba(15,27,51,.45)] ring-1 ring-slate-900/5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 ref={titleRef} tabIndex={-1} className="text-lg font-semibold tracking-tight focus:outline-none">
            {showSettings ? copy.settingsTitle : copy.title}
          </h2>
          {canClose && (
            <button
              type="button"
              onClick={close}
              aria-label={copy.close}
              className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {showSettings ? (
          <>
            <div className="mt-2 divide-y divide-slate-100">
              <div className="flex items-center justify-between gap-5 py-3.5">
                <div>
                  <p className="text-[15px] font-semibold">{copy.necessary}</p>
                  <p className="mt-0.5 text-sm leading-snug text-slate-600">{copy.necessaryDescription}</p>
                </div>
                <span className="shrink-0 text-sm text-slate-500">{copy.alwaysActive}</span>
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-5 py-3.5">
                <span>
                  <span className="block text-[15px] font-semibold">{copy.analytics}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-slate-600">{copy.analyticsDescription}</span>
                </span>
                <span className="relative inline-flex shrink-0">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={analytics}
                    onChange={(event) => setAnalytics(event.target.checked)}
                    className="peer sr-only"
                  />
                  <span className="h-7 w-12 rounded-full bg-slate-400 transition-colors peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2" aria-hidden="true" />
                  <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" aria-hidden="true" />
                </span>
              </label>
            </div>
            <button type="button" onClick={() => commit(analytics, marketing)} className={`${primaryButton} mt-3 w-full`}>
              {copy.save}
            </button>
          </>
        ) : (
          <>
            <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{copy.intro}</p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => commit(false, false)} className={secondaryButton}>
                {copy.reject}
              </button>
              <button type="button" onClick={() => commit(true, false)} className={primaryButton}>
                {copy.accept}
              </button>
            </div>
          </>
        )}

        <div className="-mb-2 mt-1.5 flex items-center justify-between gap-4">
          {!canClose && (
            <button type="button" onClick={() => toggleSettings(!showSettings)} className={textLink}>
              {showSettings ? copy.back : copy.customize}
            </button>
          )}
          <Link href={copy.cookiesHref} className={textLink}>
            {copy.policy}
          </Link>
        </div>
      </div>
    </div>
  );
}
