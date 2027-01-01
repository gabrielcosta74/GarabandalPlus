"use client";

import { useEffect, useState } from 'react';
import type { QuotaAutopayView } from './quota-autopay-view';
import { supabaseBrowser } from './supabase-browser';

const call = async (init: RequestInit = {}) => {
  const token = (await supabaseBrowser?.auth.getSession())?.data.session?.access_token;
  const response = await fetch('/api/membership/autopay', {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  return { response, body: await response.json().catch(() => ({})) };
};

/** `null` se esta conta não pode ter a renovação automática, ou se não foi possível saber. */
export const loadQuotaAutopay = async (): Promise<QuotaAutopayView | null> => {
  try {
    return (await call()).body.autopay ?? null;
  } catch {
    return null;
  }
};

/** Para `start` e `change_card` devolve a página da Reduniq. Se não correr bem, dá um erro já escrito para a pessoa. */
export const askQuotaAutopay = async (action: 'start' | 'change_card' | 'stop', locale: 'pt' | 'en' | 'es'): Promise<{ url?: string; stopping?: boolean }> => {
  const { response, body } = await call({ method: 'POST', body: JSON.stringify({ action, locale }) });
  if (!response.ok || (action !== 'stop' && !body.url)) {
    throw new Error(body.error || (locale === 'en' ? 'Please try again.' : locale === 'es' ? 'Vuelve a intentarlo.' : 'Tenta outra vez.'));
  }
  return body;
};

/** `undefined` enquanto não se sabe. Só pergunta quando `wanted`. */
export function useQuotaAutopay(wanted: boolean) {
  const [view, setView] = useState<QuotaAutopayView | null | undefined>(undefined);
  useEffect(() => {
    if (!wanted) return;
    let here = true;
    loadQuotaAutopay().then((next) => { if (here) setView(next); });
    return () => { here = false; };
  }, [wanted]);
  return view;
}

/** Convidar a renovar quem já renova sozinho fazia-o pagar duas vezes. Enquanto não se sabe, não se convida. */
export function useRenewalInvite<Invite extends { kind: string }>(invite: Invite | null) {
  const renewal = Boolean(invite && invite.kind !== 'first');
  const view = useQuotaAutopay(renewal);
  return renewal && (view === undefined || view?.status === 'active' || view?.status === 'stopping') ? null : invite;
}
