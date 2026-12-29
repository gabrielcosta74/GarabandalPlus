import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { fetchProductForPage } from '../../../loja/[id]/product';
import ProductDetailsClient from '../../../loja/[id]/ProductDetailsClient';
import { fetchStoreProductsForPage } from '../../../../lib/store-products';
import { spanishProductPath, spanishShelf, spanishDiaryDescription, workOf } from '../../../../components/store/shop/content';
import { APP_URL } from '../../../../lib/config';
import { buildProductPath } from '../../../../lib/slug';
import { publicMetadata } from '../../../../lib/content/public-seo';

type Props = { params: Promise<{ id: string }> };
export const revalidate = 600;
const load = cache(async (id: string) => {
  const product = await fetchProductForPage(id, 'pt');
  if (!product) notFound();
  if (spanishProductPath(product.id) !== '/es/tienda/' + id) permanentRedirect(spanishProductPath(product.id));
  return product;
});

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const [book, english] = await Promise.all([load(id), fetchProductForPage(id, 'en')]);
  const work = workOf(book.id);
  const copy = work && spanishShelf.works[work.key];
  const edition = book.id === '200000057' ? 'Portugués y español' : work && spanishShelf.editions[work.edition];
  const title = copy && edition ? copy.title + ' · ' + edition : book.name;
  const pt = APP_URL + buildProductPath(book.id, book.name);
  const path = spanishProductPath(book.id);
  const metadata = publicMetadata('es', title, work?.edition === 'es' ? spanishDiaryDescription.split('\n')[0] : copy?.text || book.description, path, {
    'pt-BR': pt, 'pt-PT': pt, en: APP_URL + buildProductPath(book.id, english?.name || book.name, 'en'), es: APP_URL + path,
  });
  return { ...metadata, openGraph: { ...metadata.openGraph, images: [book.image] }, twitter: { ...metadata.twitter, images: [book.image] } };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const [product, products] = await Promise.all([load(id), fetchStoreProductsForPage('pt')]);
  return <ProductDetailsClient product={product} products={products} locale="pt" />;
}
