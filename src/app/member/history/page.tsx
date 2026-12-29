"use client";

import useSWR from 'swr';
import DashboardShell from '../../../components/dashboard/DashboardShell';
import { LoadProblem, Waiting } from '../../../components/account/AccountFrame';
import { HistoryView, type HistoryBooking } from '../../../components/account/HistoryView';
import type { QuotaPayment } from '../../../lib/quota-view';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { useAuth } from '../../../contexts/AuthContext';
import { useLocale, useSiteLocale } from '../../../contexts/LocaleContext';

const fetchHistory = async ([, userId]: [string, string]) => {
  const [quotas, bookings] = await Promise.all([
    supabaseBrowser.from('pagamentos_quotas').select('*').eq('user_id', userId).order('data_pagamento', { ascending: false }),
    supabaseBrowser.from('bookings').select('id, created_at, status, pilgrimage:pilgrimages(title, start_date)').eq('user_id', userId).order('created_at', { ascending: false }),
  ]);
  if (quotas.error || bookings.error) throw quotas.error || bookings.error;
  return { payments: quotas.data as QuotaPayment[], bookings: bookings.data as unknown as HistoryBooking[] };
};

export default function MemberHistoryPage() {
  const { user } = useAuth();
  const isEs = useSiteLocale().locale === 'es';
  const isEn = useLocale().locale === 'en';
  const { data, error, mutate } = useSWR(user ? ['my-history', user.id] as [string, string] : null, fetchHistory);

  return (
    <DashboardShell title={isEs ? 'Historial' : isEn ? 'History' : 'Histórico'}>
      {data ? <HistoryView isEn={isEn} payments={data.payments} bookings={data.bookings} />
        : error ? <LoadProblem isEn={isEn} onRetry={() => mutate()} />
          : <Waiting isEn={isEn} />}
    </DashboardShell>
  );
}
