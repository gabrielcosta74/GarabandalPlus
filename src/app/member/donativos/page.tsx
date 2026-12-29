"use client";

import useSWR from 'swr';
import DashboardShell from '../../../components/dashboard/DashboardShell';
import { LoadProblem, Waiting } from '../../../components/account/AccountFrame';
import { DonationsView, type Donation } from '../../../components/account/DonationsView';
import { supabaseBrowser } from '../../../lib/supabase-browser';
import { useAuth } from '../../../contexts/AuthContext';
import { useLocale, useSiteLocale } from '../../../contexts/LocaleContext';

const fetchDonations = async ([, userId, email]: [string, string, string | undefined]) => {
  const filters = [`user_id.eq.${userId}`];
  if (email) filters.push(`donor_email.eq.${email}`);
  const { data, error } = await supabaseBrowser
    .from('donations')
    .select('id, amount_cents, created_at, description, status, method')
    .or(filters.join(','))
    .neq('status', 'failed')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Donation[];
};

export default function MemberDonationsPage() {
  const { user } = useAuth();
  const isEs = useSiteLocale().locale === 'es';
  const isEn = useLocale().locale === 'en';
  const { data, error, mutate } = useSWR(user ? ['my-donations', user.id, user.email] as [string, string, string | undefined] : null, fetchDonations);

  return (
    <DashboardShell
      title={isEs ? 'Tus donativos' : isEn ? 'Your donations' : 'Os teus donativos'}
      subtitle={data?.length ? (isEs ? 'Gracias por apoyar al Apostolado de Garabandal.' : isEn ? 'Thank you for supporting the Apostolate of Garabandal.' : 'Obrigado por apoiares o Apostolado de Garabandal.') : undefined}
    >
      {data ? <DonationsView isEn={isEn} donations={data} monthly={process.env.NEXT_PUBLIC_DONATION_MONTHLY_ENABLED === '1'} />
        : error ? <LoadProblem isEn={isEn} onRetry={() => mutate()} />
          : <Waiting isEn={isEn} />}
    </DashboardShell>
  );
}
