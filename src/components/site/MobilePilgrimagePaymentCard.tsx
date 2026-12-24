'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { usePilgrimagePaymentAlerts } from '../../contexts/PilgrimagePaymentAlertsContext';
import { getPilgrimageDisplayName, type PaymentAlert } from '../../lib/pilgrimage-payment-alerts';

const MONEY_FORMATTERS = {
  pt: new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }),
  en: new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' }),
};

const deadline = (alert: PaymentAlert, isEnglish: boolean) => {
  const days = Math.abs(alert.daysUntilDue);
  if (alert.daysUntilDue < 0) {
    return isEnglish
      ? `overdue by ${days} ${days === 1 ? 'day' : 'days'}`
      : `atrasada há ${days} ${days === 1 ? 'dia' : 'dias'}`;
  }
  if (days === 0) return isEnglish ? 'due today' : 'termina hoje';
  if (days === 1) return isEnglish ? 'due tomorrow' : 'termina amanhã';
  return isEnglish ? `due in ${days} days` : `faltam ${days} dias`;
};

/** Fotografia da aldeia, escurecida para o texto branco se ler bem por cima. */
function Backdrop({ strong = false }: { strong?: boolean }) {
  return (
    <>
      <Image src="/images/pilgrimages/garabandal-aldeia-900.webp" alt="" fill loading="eager" sizes="(max-width: 1023px) 100vw" className="-z-20 object-cover object-[50%_60%]" />
      <span aria-hidden="true" className={`absolute inset-0 -z-10 bg-gradient-to-t ${strong ? 'from-black/90 via-black/65 to-black/45' : 'from-black/80 via-black/40 to-black/10'}`} />
    </>
  );
}

type MobilePilgrimagePaymentCardProps = {
  href: string;
  isAuthenticated: boolean;
  isEnglish: boolean;
  isActive?: boolean;
  onClick: () => void;
};

export default function MobilePilgrimagePaymentCard({
  href,
  isAuthenticated,
  isEnglish,
  isActive = false,
  onClick,
}: MobilePilgrimagePaymentCardProps) {
  const { alerts, primaryAlert } = usePilgrimagePaymentAlerts();
  const alert = isAuthenticated ? primaryAlert : null;
  const title = isEnglish ? 'My registrations' : 'As minhas inscrições';

  if (!alert) {
    return (
      <Link
        href={href}
        onClick={onClick}
        aria-current={isActive ? 'page' : undefined}
        className="relative isolate mb-3 flex h-32 items-end justify-between gap-4 overflow-hidden rounded-2xl bg-ink p-5 text-white transition-transform duration-200 active:scale-[0.985] motion-reduce:transition-none"
      >
        <Backdrop />
        <span>
          <span className="block text-[22px] font-semibold leading-tight tracking-[-0.025em]">{title}</span>
          <span className="mt-1 block text-[15px] leading-snug text-white/85">
            {isEnglish ? 'See your pilgrimages and payments' : 'Ver peregrinações e pagamentos'}
          </span>
        </span>
        <ChevronRight size={20} className="mb-1 shrink-0 text-white/80" aria-hidden="true" />
      </Link>
    );
  }

  const money = MONEY_FORMATTERS[isEnglish ? 'en' : 'pt'];
  const extra = alerts.length - 1;
  const label = alert.kind === 'deposit'
    ? (isEnglish ? 'Registration fee' : 'Taxa de inscrição')
    : alert.severity === 'overdue'
      ? (isEnglish ? 'Installment' : 'Prestação')
      : (isEnglish ? 'Next installment' : 'Próxima prestação');

  return (
    <section aria-label={isEnglish ? 'Pilgrimage payment' : 'Pagamento da peregrinação'} className="relative isolate mb-3 overflow-hidden rounded-2xl bg-ink p-5 pb-3 text-white">
      <Backdrop strong />
      <p className="max-w-[24ch] text-xl font-semibold leading-snug tracking-[-0.02em] text-balance">{getPilgrimageDisplayName(alert.pilgrimageName)}</p>
      <p className="mt-12 text-[15px] text-white/85">
        {label}{', '}
        <span className="font-semibold text-white">{deadline(alert, isEnglish)}</span>
      </p>
      <p className="mt-1 text-[38px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{money.format(alert.amountDue)}</p>
      <Link href={alert.paymentUrl} onClick={onClick} className="mt-5 flex h-[3.25rem] items-center justify-center rounded-full bg-white text-[17px] font-semibold text-ink transition-transform duration-200 active:scale-[0.985] motion-reduce:transition-none">
        {isEnglish ? 'Pay now' : 'Pagar agora'}
      </Link>
      <Link href={href} onClick={onClick} aria-current={isActive ? 'page' : undefined} className="mt-1 flex h-11 items-center justify-center text-[15px] font-medium text-white/90 active:opacity-60">
        {extra > 0
          ? (isEnglish ? `See registrations (+${extra} to pay)` : `Ver inscrições (+${extra} por pagar)`)
          : (isEnglish ? 'See all registrations' : 'Ver todas as inscrições')}
      </Link>
    </section>
  );
}
