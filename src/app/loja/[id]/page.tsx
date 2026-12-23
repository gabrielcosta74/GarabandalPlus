import { supabaseServer } from '../../../lib/supabase';
import { notFound } from 'next/navigation';
import ProductDetailsClient from './ProductDetailsClient';
import { type AppLocale } from '../../../lib/locale-routing';
import { getStoreProductTypeText, localizeStoreProductText } from '../../../lib/store-i18n';
import { fetchStoreProductsForPage } from '../../../lib/store-products';
import { inferIsDigitalProduct } from '../../../lib/product-kind';

type Props = {
  params: Promise<{ id: string }>;
};

// Fetch product server-side so Googlebot sees the content in HTML
export const fetchProductForPage = async (param: string, locale: AppLocale = 'pt') => {
  if (!supabaseServer) return null;
  const rawId = decodeURIComponent(param);
  const candidates = new Set<string>([rawId]);
  if (rawId.includes('--')) {
    candidates.add(rawId.split('--')[0]);
  }
  if (rawId.includes('-')) {
    const parts = rawId.split('-');
    for (let i = parts.length - 1; i >= 1; i--) {
      candidates.add(parts.slice(0, i).join('-'));
    }
  }

  try {
    const { data, error } = await supabaseServer
      .from('store_products')
      .select(
        'product_id, sku, name, name_en, description, description_en, category_id, category, price, currency, stock, is_active, is_physical, type_id, metadata, image_url, digital_url, allowed_countries, tax_rate, specifications, variants:product_variants(*)',
      )
      .in('product_id', Array.from(candidates))
      .eq('is_active', true);

    if (error) throw error;

    if (!data || data.length === 0) return null;
    const best = data.reduce((b: any, c: any) => {
      if (!b) return c;
      return (c.product_id || '').length > (b.product_id || '').length ? c : b;
    }, null as any);

    const isDigital = inferIsDigitalProduct({
      isPhysical: best.is_physical,
      typeId: best.type_id,
      category: best.category,
      name: best.name,
      digitalUrl: best.digital_url,
    });
    const isPhysical = !isDigital;
    const localized = localizeStoreProductText(best, locale);
    const typeText = getStoreProductTypeText(isPhysical, locale);

    // This object is serialised into the page, so the file address stays here.
    const { digital_url: _fileAddress, ...publicProduct } = best;

    // Normalise to match Product type expected by client component
    return {
      ...publicProduct,
      id: best.product_id,
      name: localized.name,
      name_pt: best.name,
      name_en: best.name_en,
      description: localized.description,
      category: localized.category,
      image: best.image_url,
      isPhysical,
      allowedCountries: best.allowed_countries || [],
      taxRate: best.tax_rate,
      variants: best.variants || [],
      type: best.type_id,
      tag: typeText.tag,
      format: typeText.format,
    };
  } catch (error) {
    console.error('[store] fetchProductForPage failed', error);
    throw error;
  }
};

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const [product, products] = await Promise.all([fetchProductForPage(id), fetchStoreProductsForPage('pt')]);
  if (!product) notFound();
  return <ProductDetailsClient product={product} products={products} locale="pt" />;
}
