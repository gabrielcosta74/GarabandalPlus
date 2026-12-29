import { spanishProductPath } from '../../../../components/store/shop/content';
import type { Metadata } from 'next';
import { APP_URL } from '../../../../lib/config';
import { buildProductPath } from '../../../../lib/slug';
import { getAdditionalProductImageUrls, toAbsoluteStoreImageUrl } from '../../../../lib/store-merchandising';
import { getBookLanguages, getProductSeo } from '../../../../lib/store-seo';
import { fetchProductForPage } from '../../../loja/[id]/product';
import {
  buildMerchantReturnPolicy,
  buildOfferShippingDetails,
  buildProductIdentifierStructuredData,
  buildProductReviewStructuredData,
  getPriceValidUntil,
  getProductSchemaType,
} from '../../../../lib/product-schema';

type Props = {
  params: Promise<{ id: string }>;
  children: React.ReactNode;
};

const getAbsoluteImageUrl = (image?: string | null) => {
  if (!image) return undefined;
  if (image.startsWith('http://') || image.startsWith('https://')) return image;
  return `${APP_URL}${image.startsWith('/') ? image : `/${image}`}`;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const product = await fetchProductForPage(id, 'en');
  const canonicalPath = product?.id
    ? buildProductPath(product.id, product.name, 'en')
    : `/en/store/${id}`;
  const canonicalUrl = `${APP_URL}${canonicalPath}`;
  const ptPath = product?.id
    ? buildProductPath(product.id, (product as any).name_pt || product.name, 'pt')
    : `/loja/${id}`;

  const seo = product?.id ? getProductSeo(product.id, 'en') : null;
  const title = seo?.title ?? (product?.name
    ? `${product.name} | Garabandal Apostolate Store`
    : 'Product | Garabandal Apostolate Store');
  const description = seo?.description ?? (product?.description
    ? String(product.description).slice(0, 155)
    : 'Books, rosaries and devotional items from the Garabandal Apostolate online store.');
  const image = getAbsoluteImageUrl(product?.image) || `${APP_URL}/opengraph-image`;

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: {
          ...(product ? { es: APP_URL + spanishProductPath(product.id) } : {}),
        en: canonicalUrl,
        'pt-PT': `${APP_URL}${ptPath}`,
        'pt-BR': `${APP_URL}${ptPath}`,
      },
    },
    openGraph: {
      url: canonicalUrl,
      title,
      description,
      type: 'website',
      locale: 'en_US',
      siteName: 'Garabandal Apostolate',
      images: [{ url: image, width: 800, height: 800, alt: product?.name || title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export default async function EnglishStoreProductLayout({ children, params }: Props) {
  const { id } = await params;
  const product = await fetchProductForPage(id, 'en');

  if (!product) return children;

  const productUrl = `${APP_URL}${buildProductPath(product.id, product.name, 'en')}`;
  const availability =
    typeof product.stock === 'number' && product.stock <= 0
      ? 'https://schema.org/OutOfStock'
      : 'https://schema.org/InStock';
  const isBook = product.type_id?.includes('book');
  const isDigital = !product.isPhysical;

  const productImages = [
    ...(product.image ? [getAbsoluteImageUrl(product.image)] : []),
    ...getAdditionalProductImageUrls(product.id, product.metadata, product.image)
      .map((image) => toAbsoluteStoreImageUrl(image, APP_URL)),
  ].filter(Boolean);

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${APP_URL}/en` },
      { '@type': 'ListItem', position: 2, name: 'Store', item: `${APP_URL}/en/store` },
      { '@type': 'ListItem', position: 3, name: product.name, item: productUrl },
    ],
  };

  const productSchema = {
    '@context': 'https://schema.org',
    '@type': getProductSchemaType(Boolean(isBook)),
    '@id': `${productUrl}#product`,
    name: product.name,
    description: product.description || undefined,
    image: productImages.length > 0 ? productImages : undefined,
    ...buildProductIdentifierStructuredData(product.metadata, {
      isBook: Boolean(isBook),
      sku: product.sku || product.id,
      productId: product.id,
    }),
    url: productUrl,
    inLanguage: getBookLanguages(product.id) ?? 'en',
    ...buildProductReviewStructuredData(product.metadata, product.name),
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: product.currency || 'EUR',
      price: Number(product.price || 0).toFixed(2),
      availability,
      itemCondition: 'https://schema.org/NewCondition',
      priceValidUntil: getPriceValidUntil(),
      shippingDetails: buildOfferShippingDetails(isDigital, product.currency || 'EUR', product.allowedCountries),
      hasMerchantReturnPolicy: buildMerchantReturnPolicy(isDigital),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      {children}
    </>
  );
}
