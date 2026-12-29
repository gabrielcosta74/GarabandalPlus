import { loadMeta } from '../../lib/donations';
import HomePageClient from '../../components/home/HomePageClient';
import type { Metadata } from 'next';
import { getPilgrimagesAction } from '../peregrinacoes/actions';
import { getFeaturedProducts } from '../loja-online/actions';
import { getHomeReading } from '../../lib/library/data';
import { getHomeLives } from '../../lib/youtube';
import { APP_URL } from '../../lib/config';
import { localeHomeAlternates } from '../../components/content/LocaleHomePage';
import { publicMetadata } from '../../lib/content/public-seo';
import { jsonLdScript } from '../../lib/content/content-seo';

export const revalidate = 600;

const title = 'Garabandal: apariciones y mensajes | Apostolado de Garabandal';
const description = 'Descubre la historia de San Sebastián de Garabandal en Cantabria, los dos mensajes de la Virgen del Carmen y los testimonios de las cuatro videntes.';

export const metadata: Metadata = {
  ...publicMetadata('es', title, description, '/es', localeHomeAlternates('es').languages),
  title: { absolute: title },
};

export default async function EsHomePage() {
  const [meta, { data: pilgrimages }, products, reading, lives] = await Promise.all([
    loadMeta(),
    getPilgrimagesAction(),
    getFeaturedProducts(),
    getHomeReading('es'),
    getHomeLives(),
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript({
        '@context': 'https://schema.org', '@type': 'WebPage', name: title, description,
        url: APP_URL + '/es', inLanguage: 'es-ES',
      }) }} />
      <HomePageClient meta={meta} pilgrimages={pilgrimages} products={products} reading={reading} lives={lives} locale="es" />
    </>
  );
}
