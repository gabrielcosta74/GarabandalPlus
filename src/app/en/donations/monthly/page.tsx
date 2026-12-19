import type { Metadata } from 'next';
import MonthlyPage from '../../../../components/donations/monthly/MonthlyPage';

export const metadata: Metadata = {
    title: 'Your monthly donation',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

export default function Page() {
    return <MonthlyPage isEn />;
}
