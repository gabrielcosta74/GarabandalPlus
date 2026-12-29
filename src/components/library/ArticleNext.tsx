import { getNextReads } from '../../lib/library/data';
import { LIBRARY_PATH, type LibraryLocale } from '../../lib/library/curation';
import { LibraryFeature, LibraryRow, minutesLabel } from './LibraryCards';
import { LibraryLink } from './LibraryLink';
import { LibraryScene } from './LibraryScene';

// Páginas de serviço (contactos, agradecimentos…): não são artigos, não têm «A seguir».
export const NOT_ARTICLE = /contat|contact|obrigado|apostolado-garabandal|our-apostolate|apostolate-home|casa-de-acolhimento|socio|become-a-member|permissao|divulgador/;

const COPY = {
  es: { next: 'A continuación', cta: 'Seguir leyendo', related: 'También te puede interesar', all: 'Ver todo sobre Garabandal' },
  pt: { next: 'A seguir', cta: 'Ler a seguir', related: 'Também pode gostar', all: 'Ver tudo sobre Garabandal' },
  en: { next: 'Read next', cta: 'Read next', related: 'You may also like', all: 'See everything about Garabandal' },
};

/** Fim de um artigo: o que ler depois e três artigos próximos. */
export async function ArticleNext({ id, slug, locale }: { id: string; slug: string; locale: LibraryLocale }) {
  if (NOT_ARTICLE.test(slug)) return null;
  const reads = await getNextReads(locale, id);
  if (!reads) return null;
  const { next, related } = reads;
  const t = COPY[locale];

  return (
    <aside aria-label={t.next} className="relative isolate overflow-hidden bg-[#0a0b0d] px-5 py-12 font-sans text-white lg:py-20">
      <LibraryScene cover={next.cover} melt="down" narrow className="h-[31rem] lg:h-[40rem]" />
      <div className="mx-auto max-w-[72rem]">
        <LibraryFeature href={next.href} eyebrow={t.next} title={next.title} text={minutesLabel(next.minutes, locale)} cta={t.cta} area="article_next" />
        {related.length > 0 && (
          <>
            <h2 className="mb-2 mt-11 text-2xl font-semibold leading-tight tracking-[-0.025em] lg:mb-4 lg:mt-14 lg:text-[1.625rem]">{t.related}</h2>
            <ul className="grid lg:grid-cols-3 lg:gap-x-10">
              {related.map((item) => <li key={item.key}><LibraryRow item={item} area="article_related" locale={locale} /></li>)}
            </ul>
          </>
        )}
        <LibraryLink href={LIBRARY_PATH[locale]} area="article_all" className="mt-6 inline-flex h-[3.25rem] items-center rounded-full border border-white/35 px-7 text-lg font-semibold text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white lg:mt-8">
          {t.all}
        </LibraryLink>
      </div>
    </aside>
  );
}
