import type { Metadata } from 'next';
import { Geist } from 'next/font/google';

import ReaderGate from '../../../components/admin/contabilidade/ReaderGate';
import '../../../components/admin/contabilidade/ledger.css';

const ledgerSans = Geist({ subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = { title: 'Contabilidade' };

/** Read-only Contabilidade for the accountant. Outside AdminLayout on purpose: no admin menu. */
export default function ContabilistaPage() {
  return (
    <div className={`${ledgerSans.className} min-h-screen bg-gray-50 antialiased [&_button:not(:disabled)]:cursor-pointer [&_[role=button]]:cursor-pointer`}>
      <ReaderGate />
    </div>
  );
}
