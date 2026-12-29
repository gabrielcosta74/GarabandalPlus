"use client";

import DashboardShell from '../../../components/dashboard/DashboardShell';
import { LoadProblem, Waiting } from '../../../components/account/AccountFrame';
import { TripsView } from '../../../components/account/TripsView';
import { useTrips } from '../../../components/account/trips';
import { useAuth } from '../../../contexts/AuthContext';
import { useLocale, useSiteLocale } from '../../../contexts/LocaleContext';

export default function MyBookingsPage() {
    const { user } = useAuth();
    const isEs = useSiteLocale().locale === 'es';
    const isEn = useLocale().locale === 'en';
    const { data, error, mutate } = useTrips(user?.id);

    return (
        <DashboardShell title={isEs ? 'Tus peregrinaciones' : isEn ? 'Your pilgrimages' : 'As tuas peregrinações'}>
            {data ? <TripsView isEn={isEn} trips={data} />
                : error ? <LoadProblem isEn={isEn} onRetry={() => mutate()} />
                    : <Waiting isEn={isEn} />}
        </DashboardShell>
    );
}
