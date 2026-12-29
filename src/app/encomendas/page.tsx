"use client";

import useSWR from 'swr';
import DashboardShell from '../../components/dashboard/DashboardShell';
import { LoadProblem, Waiting } from '../../components/account/AccountFrame';
import { OrdersView } from '../../components/account/OrdersView';
import { fetchWithSession } from '../../components/account/fetchWithSession';
import { useAuth } from '../../contexts/AuthContext';
import { useLocale } from '../../contexts/LocaleContext';

export default function EncomendasPage() {
  const { user } = useAuth();
  const isEn = useLocale().locale === 'en';
  const { data, error, mutate } = useSWR(user ? '/api/store/orders' : null, fetchWithSession, { shouldRetryOnError: false });

  return (
    <DashboardShell title={isEn ? 'Purchases' : 'Compras'}>
      {data ? <OrdersView isEn={isEn} orders={data.orders || []} />
        : error ? <LoadProblem isEn={isEn} onRetry={() => mutate()} />
          : <Waiting isEn={isEn} />}
    </DashboardShell>
  );
}
