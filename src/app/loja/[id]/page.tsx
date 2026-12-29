import { fetchProductForPage } from './product';
import { notFound } from 'next/navigation';
import ProductDetailsClient from './ProductDetailsClient';
import { fetchStoreProductsForPage } from '../../../lib/store-products';

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const [product, products] = await Promise.all([fetchProductForPage(id), fetchStoreProductsForPage('pt')]);
  if (!product) notFound();
  return <ProductDetailsClient product={product} products={products} locale="pt" />;
}
