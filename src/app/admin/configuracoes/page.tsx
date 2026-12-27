"use client";

import AdminLayout from '../../../components/admin/AdminLayout';
import SecuritySettings from '../../../components/admin/security/SecuritySettings';

export default function AdminConfiguracoesPage() {
  return (
    <AdminLayout title="Sistema" className="bg-white!">
      <SecuritySettings />
    </AdminLayout>
  );
}
