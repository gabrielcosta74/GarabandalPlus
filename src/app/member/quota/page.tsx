"use client";

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import VIPLayout from '../../../components/member/VIPLayout';
import area from '../../../components/account/area.module.css';
import base from '../../../components/booking/booking.module.css';
import QuotaBillingSheet from '../../../components/membership/quota/QuotaBillingSheet';
import { QuotaView, type QuotaProfile } from '../../../components/membership/quota/QuotaView';
import s from '../../../components/membership/quota/quota.module.css';
import { useAuth } from '../../../contexts/AuthContext';
import { useLocale, useSiteLocale } from '../../../contexts/LocaleContext';
import { resolveCountryMeta } from '../../../lib/country-utils';
import { calculateMembershipReduniqCharge, getMembershipAmountClient } from '../../../lib/membership-pricing';
import { REDUNIQ_SOLUTIONS } from '../../../lib/payment-options';
import { missingQuotaBilling, type QuotaBilling } from '../../../lib/quota-billing';
import type { QuotaPayment } from '../../../lib/quota-view';
import { supabaseBrowser } from '../../../lib/supabase-browser';

const QUOTA_AMOUNT = getMembershipAmountClient();
const QUOTA_CHARGE = calculateMembershipReduniqCharge(QUOTA_AMOUNT);

export default function MemberQuotaPage() {
  const { locale } = useLocale();
  const isEs = useSiteLocale().locale === 'es';
  const isEn = locale === 'en';
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const [data, setData] = useState<{ member: QuotaProfile & QuotaBilling; payments: QuotaPayment[] | null } | 'failed' | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Método escolhido, à espera dos dados que faltam para a fatura.
  const [asking, setAsking] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabaseBrowser || !userId) return;
    setData(null);
    const [member, payments] = await Promise.all([
      supabaseBrowser
        .from('membros')
        .select('nome, email, address, postal_code, city, country, nif, numero_socio, estado_quota, proxima_quota, is_membro, tipo_subscricao, data_adesao')
        .eq('id', userId)
        .maybeSingle(),
      supabaseBrowser
        .from('pagamentos_quotas')
        .select('id, valor, metodo_pagamento, estado, data_pagamento, notes, quota_year')
        .eq('user_id', userId)
        .order('data_pagamento', { ascending: false }),
    ]);
    // Sem saber o estado da quota, não se pode convidar a pagar.
    setData(member.error ? 'failed' : { member: member.data ?? {}, payments: payments.error ? null : payments.data });
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  // Voltar atrás a partir da página da Reduniq mostra esta página como ficou: o botão tem de voltar a funcionar.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => { if (event.persisted) setProcessing(false); };
    window.addEventListener('pageshow', restored);
    return () => window.removeEventListener('pageshow', restored);
  }, []);

  const pay = (method: string) => {
    if (!data || data === 'failed') return;
    if (missingQuotaBilling(data.member).length) setAsking(method);
    else void openPayment(method, data.member);
  };

  const saveAndPay = async (values: QuotaBilling) => {
    const failed = isEs ? 'No se ha podido guardar. Vuelve a intentarlo.' : isEn ? 'We could not save it. Please try again.' : 'Não foi possível guardar. Tenta outra vez.';
    if (!supabaseBrowser || !userId || !asking || !data || data === 'failed') return failed;
    const { data: saved, error: saveError } = await supabaseBrowser
      .from('membros').update({ ...values, updated_at: new Date().toISOString() }).eq('id', userId).select('id');
    if (saveError || !saved?.length) return failed;
    const member = { ...data.member, ...values };
    setData({ ...data, member });
    setAsking(null);
    void openPayment(asking, member);
    return null;
  };

  const openPayment = async (method: string, member: QuotaProfile) => {
    if (!userId) return;
    setProcessing(true);
    setError(null);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: QUOTA_AMOUNT,
          type: 'membership',
          locale: isEn ? 'en' : 'pt',
          userId,
          provider: 'reduniq',
          paymentOptionId: method,
          reduniqSolution: REDUNIQ_SOLUTIONS[method],
          donorName: member.nome || undefined,
          donorEmail: member.email || undefined,
          donorCountry: resolveCountryMeta(member.country || null)?.code,
          donorNif: member.nif || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.url) {
        throw new Error(body.message || (isEn ? 'Please try again.' : 'Tenta outra vez.'));
      }
      window.location.href = body.url;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (isEn ? 'Please try again.' : 'Tenta outra vez.'));
      setProcessing(false);
    }
  };

  return (
    <VIPLayout className={`${base.page} ${area.page}`} showQuotaWarning={false}>
      {data === 'failed' ? (
        <div className={`${base.wrap} ${s.problem}`} role="alert">
          <h1 className={base.title}>{isEs ? 'No se ha podido cargar tu cuota' : isEn ? 'We could not load your annual fee' : 'Não foi possível carregar a tua quota'}</h1>
          <button type="button" className={base.solid} onClick={load}>{isEs ? 'Volver a intentarlo' : isEn ? 'Try again' : 'Tentar outra vez'}</button>
        </div>
      ) : data ? (
        <>
        <QuotaView
          isEn={isEn}
          member={data.member}
          payments={data.payments}
          charge={QUOTA_CHARGE}
          processing={processing}
          error={error}
          onPay={pay}
          onEditInvoice={() => router.push(isEs ? '/es/account/profile' : isEn ? '/en/account/profile' : '/account/profile')}
        />
        {asking && (
          <QuotaBillingSheet
            isEn={isEn}
            member={data.member}
            fields={missingQuotaBilling(data.member)}
            onClose={() => setAsking(null)}
            onSave={saveAndPay}
          />
        )}
        </>
      ) : (
        <div className={s.wait} role="status" aria-label={isEs ? 'Cargando' : isEn ? 'Loading' : 'A carregar'}><Loader2 size={30} className={base.spin} /></div>
      )}
    </VIPLayout>
  );
}
