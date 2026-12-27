import type { Metadata } from 'next';

import ReaderGate from '../../../components/admin/contabilidade/ReaderGate';
import '../../../components/admin/contabilidade/ledger.css';

export const metadata: Metadata = { title: 'Contabilidade' };

/** Read-only Contabilidade for the accountant. Outside AdminLayout on purpose: no admin menu. */
export default function ContabilistaPage() {
  return <div className="ledger min-h-screen bg-white antialiased"><ReaderGate /></div>;
}
