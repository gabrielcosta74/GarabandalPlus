"use client";

import AdminLayout from '../../../components/admin/AdminLayout';
import TransactionsUnifiedManager from '../../../components/admin/TransactionsUnifiedManager';

export default function AdminTransacoesPage() {
  return (
    <AdminLayout title="Finanças" className="bg-white!">
      <TransactionsUnifiedManager />
    </AdminLayout>
  );
}
