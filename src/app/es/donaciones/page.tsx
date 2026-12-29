import { publicMetadata, sectionLanguages } from '../../../lib/content/public-seo';
import DonationsClient from '../../donations/DonationsClient';
import { loadDonationsCount, loadMeta } from '../../../lib/donations';

export const revalidate = 600;
export const metadata = publicMetadata('es', 'Donativos para la casa de acogida de Garabandal',
  'Ayuda a rehabilitar la casa de acogida cerca de Garabandal. Consulta el proyecto, la recaudación y las formas de colaborar con el Apostolado.',
  '/es/donaciones', sectionLanguages('donations'));

export default async function DonacionesPage() {
  const [meta, count] = await Promise.all([loadMeta(), loadDonationsCount()]);
  return <DonationsClient initialProgress={{ ...meta, count }} />;
}
