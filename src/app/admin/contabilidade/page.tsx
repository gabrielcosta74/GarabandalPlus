import AdminLayout from '../../../components/admin/AdminLayout';
import ContabilidadeView from '../../../components/admin/contabilidade/ContabilidadeView';
import '../../../components/admin/contabilidade/ledger.css';

export default function AdminContabilidadePage() {
  return (
    <AdminLayout title="Contabilidade" className="bg-white!">
      <ContabilidadeView />
    </AdminLayout>
  );
}
