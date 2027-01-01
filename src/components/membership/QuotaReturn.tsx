"use client";

import Link from 'next/link';
import { Check, Clock, Loader2, X } from 'lucide-react';

/** `/quota` in the mobile app. */
const APP_QUOTA_URL = 'garabandalmembros://quota';

type QuotaReturnState = 'confirming' | 'paid' | 'pending' | 'failed';

const COPY = {
  pt: {
    confirming: { title: 'A confirmar o pagamento', text: '' },
    paid: { title: 'Quota renovada', text: 'Obrigado por continuar connosco.' },
    pending: { title: 'Pagamento por confirmar', text: 'A quota fica em dia assim que o pagamento for confirmado. Não precisa de pagar outra vez.' },
    failed: { title: 'Pagamento não concluído', text: 'A sua quota não mudou. Pode tentar novamente.' },
    app: 'Voltar à app',
    site: 'Ver a minha quota',
  },
  en: {
    confirming: { title: 'Confirming your payment', text: '' },
    paid: { title: 'Annual fee renewed', text: 'Thank you for staying with us.' },
    pending: { title: 'Payment being confirmed', text: 'Your fee is up to date as soon as the payment is confirmed. There is no need to pay again.' },
    failed: { title: 'Payment not completed', text: 'Your fee has not changed. You can try again.' },
    app: 'Back to the app',
    site: 'View my annual fee',
  },
};

/** «A próxima quota sai do seu cartão a 15 de janeiro de 2028.» */
export const renewalNote = (locale: 'pt' | 'en', renewsOn: string) => {
  const day = new Date(renewsOn).toLocaleDateString(locale === 'en' ? 'en-GB' : 'pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return locale === 'en'
    ? `Your next annual fee will be charged to your card on ${day}. You can cancel at any time on your annual fee page.`
    : `A próxima quota sai do seu cartão a ${day}. Pode cancelar quando quiser, na página da sua quota.`;
};

const ICONS = { confirming: Loader2, paid: Check, pending: Clock, failed: X };

/** Where the payment page returns after a renewal, or after paying from the app. */
export default function QuotaReturn({ fromApp, locale, quotaPath, state, renewsOn = null }: {
  fromApp: boolean;
  locale: 'pt' | 'en';
  quotaPath: string;
  state: QuotaReturnState;
  /** O dia em que a próxima sai sozinha do cartão, se a renovação automática ficou ligada. */
  renewsOn?: string | null;
}) {
  const copy = COPY[locale];
  const { title, text } = copy[state];
  const Icon = ICONS[state];
  // A app é escura; no site, o regresso é claro como a página onde se pagou.
  const look = fromApp
    ? { page: 'bg-[#0C0D10] text-white', icon: 'bg-white/10', text: 'text-white/70', button: 'bg-white !text-black' }
    : { page: 'bg-white text-ink', icon: state === 'paid' ? 'bg-[#1f9d6e] text-white' : 'bg-[#f6f6f8]', text: 'text-muted', button: 'bg-ink !text-white' };
  const button = `mt-8 flex h-14 w-full items-center justify-center rounded-full px-6 text-[17px] font-semibold ${look.button}`;

  return (
    <main className={`flex min-h-screen items-center justify-center p-6 text-center ${look.page}`}>
      <div aria-live="polite" className="w-full max-w-sm">
        <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${look.icon}`}>
          <Icon aria-hidden="true" className={`h-8 w-8 ${state === 'confirming' ? 'animate-spin' : ''}`} />
        </div>
        <h1 className="mt-6 text-[28px] font-bold leading-tight tracking-[-0.035em]">{title}</h1>
        {text ? <p className={`mt-2 text-base ${look.text}`}>{text}</p> : null}
        {state === 'paid' && renewsOn ? <p className={`mt-2 text-base ${look.text}`}>{renewalNote(locale, renewsOn)}</p> : null}
        {state === 'confirming' ? null : fromApp
          ? <a className={button} href={APP_QUOTA_URL}>{copy.app}</a>
          : <Link className={button} href={quotaPath}>{copy.site}</Link>}
      </div>
    </main>
  );
}
