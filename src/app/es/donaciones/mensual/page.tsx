import type { Metadata } from 'next';
import MonthlyPage from '../../../../components/donations/monthly/MonthlyPage';

export const metadata: Metadata = {
    title: 'Tu donativo mensual',
    robots: { index: false, follow: false },
    alternates: { canonical: null, languages: {} },
    referrer: 'no-referrer',
};

export default function Page() {
    return <MonthlyPage isEn={false} />;
}
