import type { ReactNode } from 'react';

import AdminLayout from '../../../components/admin/AdminLayout';
import LedgerShell from '../../../components/admin/contabilidade/LedgerShell';
import '../../../components/admin/contabilidade/ledger.css';

export default function ContabilidadeLayout({ children }: { children: ReactNode }) {
  return (
    <AdminLayout title="Contabilidade" className="bg-white!">
      <LedgerShell>{children}</LedgerShell>
    </AdminLayout>
  );
}
