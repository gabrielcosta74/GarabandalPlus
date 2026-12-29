import { notFound } from 'next/navigation';
import ProductDetailsClient from '../../../loja/[id]/ProductDetailsClient';
import { fetchProductForPage } from '../../../loja/[id]/product';
import { fetchStoreProductsForPage } from '../../../../lib/store-products';

type Props = {
  params: Promise<{ id: string }>;
};

export default async function EnglishProductPage({ params }: Props) {
  const { id } = await params;
  const [product, products] = await Promise.all([fetchProductForPage(id, 'en'), fetchStoreProductsForPage('en')]);
  if (!product) notFound();
  return <ProductDetailsClient product={product} products={products} locale="en" />;
}
