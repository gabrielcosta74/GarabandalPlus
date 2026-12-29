"use client";

import useSWR from 'swr';
import DashboardShell from '../../components/dashboard/DashboardShell';
import { LoadProblem, Waiting } from '../../components/account/AccountFrame';
import { LibraryView } from '../../components/account/LibraryView';
import { fetchWithSession } from '../../components/account/fetchWithSession';
import { useAuth } from '../../contexts/AuthContext';
import { useLocale } from '../../contexts/LocaleContext';

export default function BibliotecaPage() {
  const { user } = useAuth();
  const isEn = useLocale().locale === 'en';
  const { data, error, mutate } = useSWR(user ? '/api/store/library' : null, fetchWithSession, { shouldRetryOnError: false });

  return (
    <DashboardShell title={isEn ? 'Purchases' : 'Compras'}>
      {data ? <LibraryView isEn={isEn} items={data.items || []} />
        : error ? <LoadProblem isEn={isEn} onRetry={() => mutate()} />
          : <Waiting isEn={isEn} />}
    </DashboardShell>
  );
}
