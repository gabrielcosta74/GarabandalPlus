import { Geist } from 'next/font/google';
import AppAnalytics from '../../../components/admin/analytics/AppAnalytics';

const geist = Geist({ subsets: ['latin'], display: 'swap' });

export default function AppMetricsPage() {
  return <AppAnalytics fontClassName={geist.className} />;
}
