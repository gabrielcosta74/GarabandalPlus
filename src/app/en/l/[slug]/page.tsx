import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArticleOpening } from '../../../../components/library/ArticleOpening';
import { ArticleBody } from '../../../../components/content/ArticleBody';
import { ShareBar } from '../../../../components/content/ShareBar';
import { ShareCTA } from '../../../../components/content/ShareCTA';
import { ArticleNext } from '../../../../components/library/ArticleNext';
import { getPostBySlug, getTranslationPeers, listAllSlugs } from '../../../../lib/content/queries';
import { PUBLISHED_ONLY } from '../../../../lib/content/preview';
import { breadcrumbJsonLd, buildHreflang, jsonLdScript } from '../../../../lib/content/content-seo';
import { APP_URL } from '../../../../lib/config';

export const revalidate = 600;

type Params = { slug: string };

export async function generateStaticParams(): Promise<Params[]> {
  const rows = await listAllSlugs('posts', 'en');
  return rows.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug, 'en', PUBLISHED_ONLY);
  if (!post) return { title: 'Article not found' };
  const isPreview = post.status !== 'published';

  const peers = await getTranslationPeers('post', post.id);
  const languages = buildHreflang('post', 'en', slug, peers);

  return {
    title: post.meta_title ?? post.title,
    description: post.meta_description ?? undefined,
    robots: isPreview ? { index: false, follow: false } : undefined,
    alternates: {
      canonical: `${APP_URL}/en/l/${slug}`,
      languages,
    },
    openGraph: {
      type: 'article',
      title: post.meta_title ?? post.title,
      description: post.meta_description ?? undefined,
      url: `${APP_URL}/en/l/${slug}`,
      images: (post.cover_image_url ?? post.og_image_url) ? [{ url: (post.cover_image_url ?? post.og_image_url)! }] : undefined,
      locale: 'en_US',
      siteName: 'Apostolado de Garabandal',
      publishedTime: post.published_at ?? undefined,
    },
  };
}

export default async function EnPostPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug, 'en', PUBLISHED_ONLY);
  if (!post) notFound();

  const peers = await getTranslationPeers('post', post.id);

  const cover = post.cover_image_url ?? post.og_image_url;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.meta_description ?? undefined,
    image: cover ? [cover] : undefined,
    datePublished: post.published_at ?? post.created_at,
    dateModified: post.updated_at,
    author: { '@type': 'Organization', name: 'Apostolado de Garabandal' },
    publisher: {
      '@type': 'Organization',
      name: 'Apostolado de Garabandal',
      logo: { '@type': 'ImageObject', url: `${APP_URL}/opengraph-image` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${APP_URL}/en/l/${slug}` },
    inLanguage: 'en',
  };

  const breadcrumb = breadcrumbJsonLd([
    { name: 'Home', path: '/en' },
    { name: 'Articles', path: '/en/l' },
    { name: post.title },
  ]);

  return (
    <main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(ld, breadcrumb) }}
      />
      <ArticleOpening
        kind="post"
        locale="en"
        slug={slug}
        title={post.title}
        text={post.meta_description}
        image={cover}
        html={post.content_html}
        theme={post.tags}
        date={post.published_at ?? post.created_at}
        peers={peers}
      />
      <ArticleBody html={post.content_html} />
      <ShareBar url={`${APP_URL}/en/l/${slug}`} title={post.title} locale="en" />
      <ArticleNext id={post.id} slug={slug} locale="en" />
      <ShareCTA url={`${APP_URL}/en/l/${slug}`} title={post.title} locale="en" />
    </main>
  );
}
