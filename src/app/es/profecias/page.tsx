import { CategoryIndexPage } from '../../../components/content/CategoryIndexPage';
import { categoryMetadata } from '../../../lib/content/public-seo';

export const revalidate = 600;
const CAT = 'profecias' as const;
export const metadata = categoryMetadata(CAT, 'es');

export default async function Page() {
  return <CategoryIndexPage category={CAT} locale="es" />;
}
