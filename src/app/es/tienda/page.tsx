import { publicMetadata, sectionLanguages } from '../../../lib/content/public-seo';
import StorePageClient from '../../loja/StorePageClient';
import { fetchStoreProductsForPage } from '../../../lib/store-products';

export const revalidate = 600;
export const metadata = publicMetadata('es', 'Libros y guías de Garabandal',
  'Consulta los libros del Apostolado, el Diario de Conchita y la guía bilingüe del peregrino. Descubre las ediciones digitales disponibles en España.',
  '/es/tienda', sectionLanguages('store'));

export default async function TiendaPage() {
  const products = await fetchStoreProductsForPage('pt');
  return <StorePageClient initialProducts={products} initialLocale="pt" />;
}
