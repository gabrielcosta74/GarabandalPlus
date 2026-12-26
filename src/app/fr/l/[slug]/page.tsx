import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArticleOpening } from '../../../../components/library/ArticleOpening';
import { ArticleBody } from '../../../../components/content/ArticleBody';
import { ShareBar } from '../../../../components/content/ShareBar';
import { ShareCTA } from '../../../../components/content/ShareCTA';
import { BlogCard } from '../../../../components/content/BlogCard';
import { getPostBySlug, getTranslationPeers, listAllSlugs, listPosts } from '../../../../lib/content/queries';
import { PUBLISHED_ONLY } from '../../../../lib/content/preview';
import { breadcrumbJsonLd, buildHreflang, jsonLdScript } from '../../../../lib/content/content-seo';
import { APP_URL } from '../../../../lib/config';

export const revalidate = 600;

type Params = { slug: string };

export async function generateStaticParams(): Promise<Params[]> {
  const rows = await listAllSlugs('posts', 'fr');
  return rows.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug, 'fr', PUBLISHED_ONLY);
  if (!post) return { title: 'Article introuvable' };
  const isPreview = post.status !== 'published';

  const peers = await getTranslationPeers('post', post.id);
  const languages = buildHreflang('post', 'fr', slug, peers);

  return {
    title: post.meta_title ?? post.title,
    description: post.meta_description ?? undefined,
    robots: isPreview ? { index: false, follow: false } : undefined,
    alternates: {
      canonical: `${APP_URL}/fr/l/${slug}`,
      languages,
    },
    openGraph: {
      type: 'article',
      title: post.meta_title ?? post.title,
      description: post.meta_description ?? undefined,
      url: `${APP_URL}/fr/l/${slug}`,
      images: (post.cover_image_url ?? post.og_image_url) ? [{ url: (post.cover_image_url ?? post.og_image_url)! }] : undefined,
      locale: 'fr_FR',
      siteName: 'Apostolado de Garabandal',
      publishedTime: post.published_at ?? undefined,
    },
  };
}

export default async function FrPostPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug, 'fr', PUBLISHED_ONLY);
  if (!post) notFound();

  const peers = await getTranslationPeers('post', post.id);
  const moreRaw = await listPosts('fr', { limit: 7 });
  const more = moreRaw.filter((p) => p.id !== post.id).slice(0, 3);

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
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${APP_URL}/fr/l/${slug}` },
    inLanguage: 'fr',
  };

  const breadcrumb = breadcrumbJsonLd([
    { name: 'Accueil', path: '/fr' },
    { name: 'Articles', path: '/fr/l' },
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
        locale="fr"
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
      <ShareBar url={`${APP_URL}/fr/l/${slug}`} title={post.title} locale="fr" />
      <ShareCTA url={`${APP_URL}/fr/l/${slug}`} title={post.title} locale="fr" />

      {more.length > 0 && (
        <section
          style={{
            background: 'rgba(15,23,42,0.03)',
            borderTop: '1px solid rgba(15,23,42,0.06)',
            padding: '3rem 1.5rem',
          }}
        >
          <div style={{ maxWidth: 1100, margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h2
                style={{
                  fontFamily: 'var(--font-serif), Georgia, serif',
                  fontSize: '1.5rem',
                  fontWeight: 700,
                  margin: 0,
                  color: 'var(--color-garabandal-dark, #0f172a)',
                }}
              >
                Plus d&apos;articles
              </h2>
              <Link href="/fr/l" style={{ fontSize: '0.9rem', color: 'var(--primary, #1d4ed8)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Voir tout
              </Link>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1.25rem',
              }}
            >
              {more.map((p) => (
                <BlogCard key={p.id} post={p} locale="fr" />
              ))}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
