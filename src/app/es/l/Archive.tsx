import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArticleHero } from '../../../components/content/ArticleHero';
import { BlogCard } from '../../../components/content/BlogCard';
import { listPosts } from '../../../lib/content/queries';
import { archiveLanguages, archiveSize, publicMetadata, spanishArchivePath } from '../../../lib/content/public-seo';

export function archiveMetadata(page: number) {
  return publicMetadata('es', 'Artículos sobre Garabandal' + (page > 1 ? ' · Página ' + page : ''),
    'Lee noticias, testimonios y reflexiones sobre las apariciones de Garabandal, la vida de fe y las peregrinaciones del Apostolado.',
    spanishArchivePath(page), page === 1 ? archiveLanguages() : undefined);
}

export default async function Archive({ page }: { page: number }) {
  const posts = await listPosts('es', { limit: archiveSize + 1, offset: (page - 1) * archiveSize });
  if (!posts.length && page > 1) notFound();
  return (
    <main>
      <ArticleHero locale="es" variant="page" title="Artículos del Apostolado"
        subtitle="Meditaciones, noticias, testimonios y reflexiones sobre Garabandal y la vida de fe."
        breadcrumbs={[{ href: '/es', label: 'Inicio' }, { label: 'Artículos', href: page > 1 ? '/es/l' : undefined }]} />
      <section className="mx-auto max-w-6xl px-5 py-12">
        {!posts.length && <p>Aún no hay artículos publicados.</p>}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.slice(0, archiveSize).map((post) => <BlogCard key={post.id} post={post} locale="es" />)}
        </div>
        <nav className="mt-12 flex items-center justify-center gap-6 text-sm" aria-label="Paginación">
          {page > 1 && <Link className="py-3 underline" href={spanishArchivePath(page - 1)} rel="prev">Anterior</Link>}
          <span aria-current="page">Página {page}</span>
          {posts.length > archiveSize && <Link className="py-3 underline" href={spanishArchivePath(page + 1)} rel="next">Siguiente</Link>}
        </nav>
      </section>
    </main>
  );
}
