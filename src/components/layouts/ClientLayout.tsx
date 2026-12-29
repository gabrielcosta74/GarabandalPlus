"use client";

import { ReactNode, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import SiteHeaderSwitch from '../site/SiteHeaderSwitch';
import SiteFooter from '../site/SiteFooter';
import { CurrencyProvider } from '../providers/CurrencyProvider';
import { AuthProvider } from '../../contexts/AuthContext';
import { LocaleProvider } from '../../contexts/LocaleContext';
import { isEnglishPathname, getPublicLocaleFromPathname } from '../../lib/locale-routing';
import type { LocaleCode } from '../../i18n';
import AuthLandingGuard from '../auth/AuthLandingGuard';
import SecondFactorGate from '../auth/SecondFactorGate';
import PublicAnalytics from '../analytics/PublicAnalytics';
import CookieConsentBanner from '../privacy/CookieConsentBanner';
import WhatsAppFloatingButton from '../site/WhatsAppFloatingButton';
import AppPromoPopup from '../promo/AppPromoPopup';
import { PilgrimagePaymentAlertsProvider } from '../../contexts/PilgrimagePaymentAlertsContext';
import PilgrimagePaymentAlerts from '../pilgrimage/PilgrimagePaymentAlerts';
import { isAuthPath, isFocusedRecoveryPath } from '../../lib/recovery-flow';

export default function ClientLayout({
    children,
    locale,
    navV2Enabled = false,
}: {
    children: ReactNode;
    locale?: LocaleCode;
    navV2Enabled?: boolean;
}) {
    const pathname = usePathname();
    const resolvedLocale: LocaleCode = locale ?? (isEnglishPathname(pathname) ? 'en' : 'pt');
    const isSpanish = getPublicLocaleFromPathname(pathname) === 'es';
    const isAdmin = pathname?.startsWith('/admin');
    const isEmbed = pathname?.startsWith('/embed');
    const isFocusedRecovery = isFocusedRecoveryPath(pathname);
    const isAuth = isAuthPath(pathname);
    const isEarlyAccessLanding = pathname === '/acesso-antecipado' || pathname?.startsWith('/acesso-antecipado/');
    const isCheckinForm = pathname?.startsWith('/dados-check-in/');
    const isPilgrimageRegistration = /^\/(?:peregrinacoes\/[^/]+\/inscrever|en\/pilgrimages\/[^/]+\/register|es\/peregrinaciones\/[^/]+\/inscripcion)(?:\/|$)/.test(pathname || '');
    // Pagar a inscrição: só o botão de voltar, sem as barras do site.
    const isPaymentPage = /^\/(?:peregrinacoes\/inscricao\/|en\/pilgrimages\/registration\/|es\/peregrinaciones\/inscripcion\/)/.test(pathname || '');
    // Na quota, só no telemóvel: a barra de baixo tapava o total e o botão «Pagar».
    const isQuota = /^\/(?:(?:en|es)\/)?member\/quota(?:\/|$)/.test(pathname || '');
    const isBookingAppPreview = process.env.NODE_ENV === 'development' && pathname === '/dev/booking-app-preview';
    const isThankYou = pathname === '/thank-you' || pathname === '/en/thank-you';
    // O convite da app para rezar juntos é uma página de ecrã inteiro, como a app.
    const isAppInvite = pathname?.startsWith('/rezar/') || pathname?.startsWith('/p/') || pathname?.startsWith('/amigo/');
    const isStore = /^\/(?:loja|loja-online|en\/store)(?:\/|$)/.test(pathname || '');
    const suppressSenderPopup = isSpanish || isAdmin || isStore || isAuth || isBookingAppPreview || isThankYou || isFocusedRecovery || isEarlyAccessLanding || isCheckinForm || isPilgrimageRegistration;
    const hideHeader = isPaymentPage || isAdmin || isAuth || isEmbed || isFocusedRecovery || isEarlyAccessLanding || isCheckinForm || isPilgrimageRegistration || isAppInvite;
    const hideFooter = isAdmin || isAuth || isEmbed || isFocusedRecovery || isEarlyAccessLanding || isCheckinForm || isPilgrimageRegistration || isAppInvite;

    useEffect(() => {
        if (!suppressSenderPopup) return;

        const hiddenElements = new Set<HTMLElement>();
        const hide = (element: HTMLElement) => {
            if (element.style.getPropertyValue('display') !== 'none' || element.style.getPropertyPriority('display') !== 'important') {
                element.style.setProperty('display', 'none', 'important');
            }
            element.setAttribute('aria-hidden', 'true');
        };
        // Sender rewrites the popup's inline style after inserting it, so each
        // hidden element is also watched for style changes.
        const styleObserver = new MutationObserver((records) => {
            records.forEach((record) => hide(record.target as HTMLElement));
        });
        const hideSenderPopup = () => {
            document
                .querySelectorAll<HTMLElement>('.sender-form-modal, .sender-modal-background, [class*="sender-subs-popup-form-"], #sender-universal ~ iframe')
                .forEach((element) => {
                    if (!hiddenElements.has(element)) {
                        hiddenElements.add(element);
                        styleObserver.observe(element, { attributes: true, attributeFilter: ['style'] });
                    }
                    hide(element);
                });
        };

        hideSenderPopup();
        const observer = new MutationObserver(hideSenderPopup);
        observer.observe(document.body, { childList: true, subtree: true });
        return () => {
            observer.disconnect();
            styleObserver.disconnect();
            hiddenElements.forEach((element) => {
                element.style.removeProperty('display');
                element.removeAttribute('aria-hidden');
            });
        };
    }, [suppressSenderPopup]);

    if (isFocusedRecovery) {
        return (
            <LocaleProvider locale={resolvedLocale}>
                <AuthLandingGuard />
                <PublicAnalytics />
                {children}
            </LocaleProvider>
        );
    }

    return (
        <LocaleProvider locale={resolvedLocale}>
            <AuthProvider>
                <PilgrimagePaymentAlertsProvider>
                    <AuthLandingGuard />
                    <SecondFactorGate />
                    <PublicAnalytics />
                    <CurrencyProvider>
                        {!hideHeader && <div className={isQuota ? 'max-lg:hidden' : 'contents'}><SiteHeaderSwitch navV2Enabled={navV2Enabled} /></div>}
                        {!hideHeader && !isQuota && <PilgrimagePaymentAlerts />}
                        {children}
                        {!hideFooter && <SiteFooter />}
                        {!isAdmin && !isEmbed && !isFocusedRecovery && !isCheckinForm && <CookieConsentBanner />}
                        {!isAdmin && !isEmbed && !isFocusedRecovery && !isEarlyAccessLanding && !isCheckinForm && !isAppInvite && !isAuth && !isSpanish && <AppPromoPopup />}
                        {!isAdmin && !isEmbed && !isFocusedRecovery && !isEarlyAccessLanding && !isCheckinForm && !isAppInvite && !isAuth && <WhatsAppFloatingButton />}
                    </CurrencyProvider>
                </PilgrimagePaymentAlertsProvider>
            </AuthProvider>
        </LocaleProvider>
    );
}
