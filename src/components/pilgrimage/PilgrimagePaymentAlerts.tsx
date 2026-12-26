'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dialog } from '@headlessui/react';
import { motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { usePilgrimagePaymentAlerts } from '../../contexts/PilgrimagePaymentAlertsContext';
import { useLocale } from '../../contexts/LocaleContext';
import { startsUnderHeader } from '../site/header-surface';
import {
  buildPaymentBannerDismissKey,
  buildPaymentPopupDismissKey,
  getPilgrimageDisplayName,
  isPaymentAlertSurfaceExcluded,
  shouldShowPaymentAlertBanner,
  shouldShowPaymentAlertPopup,
  type PaymentAlert,
} from '../../lib/pilgrimage-payment-alerts';

const MONEY_FORMATTERS = {
  pt: new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }),
  en: new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' }),
};

const formatAmount = (amount: number, locale: 'pt' | 'en') =>
  MONEY_FORMATTERS[locale].format(amount);

const formatDueDate = (value: string, locale: 'pt' | 'en') =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(value));

const deadlineText = (alert: PaymentAlert, isEn: boolean) => {
  if (alert.daysUntilDue < 0) {
    const days = Math.abs(alert.daysUntilDue);
    return isEn
      ? `Overdue by ${days} ${days === 1 ? 'day' : 'days'}`
      : `Atrasado há ${days} ${days === 1 ? 'dia' : 'dias'}`;
  }
  if (alert.daysUntilDue === 0) return isEn ? 'Due today' : 'Termina hoje';
  if (alert.daysUntilDue === 1) return isEn ? '1 day left' : 'Falta 1 dia';
  return isEn ? `${alert.daysUntilDue} days left` : `Faltam ${alert.daysUntilDue} dias`;
};

export default function PilgrimagePaymentAlerts() {
  const pathname = usePathname();
  const { locale, t } = useLocale();
  const isEn = locale === 'en';
  const { alerts, primaryAlert, userId } = usePilgrimagePaymentAlerts();
  const excluded = isPaymentAlertSurfaceExcluded(pathname);
  const urgentAlert = useMemo(
    () => alerts.find((alert) => shouldShowPaymentAlertPopup(alert)) || null,
    [alerts],
  );
  const urgentCount = useMemo(
    () => alerts.filter((alert) => shouldShowPaymentAlertPopup(alert)).length,
    [alerts],
  );
  const bannerAlert = shouldShowPaymentAlertBanner(primaryAlert) ? primaryAlert : null;
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);
  const payRef = useRef<HTMLAnchorElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!userId || !bannerAlert) {
      setBannerDismissed(false);
      return;
    }
    try {
      setBannerDismissed(
        window.sessionStorage.getItem(buildPaymentBannerDismissKey(userId, bannerAlert)) === '1',
      );
    } catch {
      setBannerDismissed(false);
    }
  }, [bannerAlert, userId]);

  useEffect(() => {
    if (!userId || !urgentAlert || excluded) {
      setPopupOpen(false);
      return;
    }
    try {
      const dismissKey = buildPaymentPopupDismissKey(userId, urgentAlert);
      setPopupOpen(window.localStorage.getItem(dismissKey) !== '1');
    } catch {
      setPopupOpen(true);
    }
  }, [excluded, urgentAlert, userId]);

  const dismissBanner = () => {
    if (userId && bannerAlert) {
      try {
        window.sessionStorage.setItem(buildPaymentBannerDismissKey(userId, bannerAlert), '1');
      } catch { /* session storage can be unavailable in private mode */ }
    }
    setBannerDismissed(true);
  };

  const dismissPopup = () => {
    if (userId && urgentAlert) {
      try {
        window.localStorage.setItem(buildPaymentPopupDismissKey(userId, urgentAlert), '1');
      } catch { /* local storage can be unavailable in private mode */ }
    }
    setPopupOpen(false);
  };

  if (!userId || excluded || !primaryAlert) return null;

  const bannerIsOverdue = bannerAlert?.severity === 'overdue';
  const popupIsOverdue = urgentAlert?.severity === 'overdue';
  const bannerPilgrimageName = bannerAlert
    ? getPilgrimageDisplayName(bannerAlert.pilgrimageName)
    : null;
  const popupPilgrimageName = urgentAlert
    ? getPilgrimageDisplayName(urgentAlert.pilgrimageName)
    : null;

  return (
    <>
      {bannerAlert && !bannerDismissed && (
        <section
          aria-live="polite"
          data-payment-banner
          className={`z-[80] ${
            startsUnderHeader(pathname)
              // Por cima da imagem de abertura, logo abaixo da barra.
              ? 'absolute inset-x-3 top-[calc(4rem+env(safe-area-inset-top,0px))] rounded-2xl shadow-lg lg:left-auto lg:right-8 lg:top-24 lg:w-[30rem]'
              : 'relative border-b border-slate-200/80 lg:pt-24'
          } bg-white text-ink`}
        >
          <div className="mx-auto flex max-w-7xl items-center gap-2 py-2.5 pl-5 pr-1.5 lg:gap-4 lg:px-6">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap gap-x-2 text-[15px] font-semibold leading-snug">
                <span className={bannerIsOverdue ? 'text-red-700' : 'text-ink'}>{deadlineText(bannerAlert, isEn)}</span>
                <span className="whitespace-nowrap tabular-nums">{formatAmount(bannerAlert.amountDue, locale)}</span>
              </p>
              <p className="text-sm leading-snug text-slate-700 lg:truncate">
                {bannerAlert.kind === 'deposit'
                  ? (isEn ? 'Registration fee' : 'Taxa de inscrição')
                  : (isEn ? 'Pilgrimage payment' : 'Prestação da peregrinação')}
                <span className="hidden lg:inline">, {bannerPilgrimageName}</span>
              </p>
            </div>
            <Link
              href={bannerAlert.paymentUrl}
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-brand px-5 text-base font-semibold !text-white transition-colors hover:bg-brand-700"
            >
              {isEn ? 'Pay' : 'Pagar'}
            </Link>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label={isEn ? 'Hide payment notice for this session' : 'Ocultar aviso de pagamento nesta sessão'}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-black/5 hover:text-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {urgentAlert && (
        <Dialog open={popupOpen} onClose={dismissPopup} initialFocus={payRef} className="relative z-[200]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/50"
            aria-hidden="true"
          />
          <div className="fixed inset-0 flex items-end justify-center overflow-y-auto sm:items-center sm:p-6">
            <Dialog.Panel className="w-full sm:max-w-md">
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { y: 48, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full rounded-t-3xl bg-white px-6 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-8 text-ink sm:rounded-3xl sm:px-8 sm:pb-5"
            >
              <Dialog.Title className="max-w-[19ch] text-[28px] font-semibold leading-[1.12] tracking-[-0.03em] text-balance">
                {popupIsOverdue
                  ? (isEn ? 'Your payment is overdue' : 'O seu pagamento está em atraso')
                  : urgentAlert.kind === 'deposit'
                    ? (isEn ? 'Complete your registration' : 'Falta concluir a sua inscrição')
                    : (isEn ? 'Your next payment is due soon' : 'O prazo da prestação está a terminar')}
              </Dialog.Title>
              <p className="mt-2 text-[17px] leading-snug text-slate-600">{popupPilgrimageName}</p>

              <p className="mt-7 text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
                {formatAmount(urgentAlert.amountDue, locale)}
              </p>
              <p className="mt-2.5 text-base text-slate-700">
                {urgentAlert.kind === 'deposit'
                  ? (isEn ? 'Registration fee' : 'Taxa de inscrição')
                  : (isEn ? 'Installment' : 'Prestação')}
                {', '}{isEn ? 'due' : 'até'} {formatDueDate(urgentAlert.dueDate, locale)}
                {'. '}
                <span className={`whitespace-nowrap font-semibold ${popupIsOverdue ? 'text-red-700' : 'text-ink'}`}>{deadlineText(urgentAlert, isEn)}</span>
              </p>

              <Link
                ref={payRef}
                href={urgentAlert.paymentUrl}
                onClick={dismissPopup}
                className="mt-7 flex h-14 items-center justify-center rounded-full bg-brand text-lg font-semibold !text-white outline-none transition-colors hover:bg-brand-700 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                {isEn ? 'Pay now' : 'Pagar agora'}
              </Link>
              {urgentCount > 1 && (
                <Link
                  href={t.urls.myRegistrations}
                  onClick={dismissPopup}
                  className="mt-2.5 flex h-14 items-center justify-center rounded-full bg-brand-50 text-lg font-medium text-brand-700 transition-colors hover:bg-brand/15"
                >
                  {isEn ? `See all ${urgentCount} payments` : `Ver os ${urgentCount} pagamentos`}
                </Link>
              )}
              <button
                type="button"
                onClick={dismissPopup}
                className="mt-1.5 flex h-12 w-full items-center justify-center rounded-full text-slate-600 transition-colors hover:text-ink"
              >
                <span className="text-base font-medium">{isEn ? 'Remind me tomorrow' : 'Lembrar amanhã'}</span>
              </button>

              <button
                type="button"
                onClick={dismissPopup}
                aria-label={isEn ? 'Close' : 'Fechar'}
                className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink"
              >
                <X className="h-[22px] w-[22px]" aria-hidden="true" />
              </button>
            </motion.div>
            </Dialog.Panel>
          </div>
        </Dialog>
      )}
    </>
  );
}
