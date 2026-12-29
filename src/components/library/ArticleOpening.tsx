import Link from 'next/link';
import { CATEGORIES, localePrefix, type CategoryKey } from '../../lib/cms/categories';
import type { ContentLocale, TranslationPeer } from '../../lib/content/queries';
import { LIBRARY_PATH } from '../../lib/library/curation';
import { clean, readingMinutes } from '../../lib/library/data';
import { openingPhoto } from '../../lib/library/opening';
import { cn } from '../../lib/utils';
import '../content/article-layout.css';
import { ArticleActions } from './ArticleActions';
import { NOT_ARTICLE } from './ArticleNext';
import { GUTTER } from './LibraryCards';
import { LibraryScene } from './LibraryScene';

const COPY: Record<ContentLocale, { home: string; articles: string; minutes: (n: number) => string; date: string }> = {
  pt: { home: 'Início', articles: 'Artigos', minutes: (n) => `${n} min de leitura`, date: 'pt-PT' },
  en: { home: 'Home', articles: 'Articles', minutes: (n) => `${n} min read`, date: 'en-GB' },
  es: { home: 'Inicio', articles: 'Artículos', minutes: (n) => `${n} min de lectura`, date: 'es-ES' },
  fr: { home: 'Accueil', articles: 'Articles', minutes: (n) => `${n} min de lecture`, date: 'fr-FR' },
  it: { home: 'Home', articles: 'Articoli', minutes: (n) => `${n} min di lettura`, date: 'it-IT' },
};

/** Topo de um artigo: fotografia de cinema, caminho, título e, numa só linha, tempo de leitura, idioma e partilha. */
export function ArticleOpening({ kind, locale, slug, title, text, image, html, theme: rawTheme, date, peers = [], preview = false }: {
  kind: 'page' | 'post';
  locale: ContentLocale;
  slug: string;
  title: string;
  text?: string | null;
  image?: string | null;
  html?: string | null;
  /** Categoria da página, ou etiquetas do artigo. */
  theme?: string | null | string[];
  /** Só nos artigos com data. */
  date?: string | null;
  peers?: TranslationPeer[];
  /** Pré-visualização de um rascunho: sem idiomas nem partilha. */
  preview?: boolean;
}) {
  const t = COPY[locale];
  const theme = ([rawTheme].flat().find((value) => value && value in CATEGORIES) ?? null) as CategoryKey | null;
  const service = kind === 'page' && NOT_ARTICLE.test(slug);
  const { cover, small } = openingPhoto(peers.find((peer) => peer.locale === 'pt')?.slug ?? slug, image, theme);
  const intro = clean(text);
  const prefix = localePrefix(locale);
  const published = date ? new Date(date) : null;

  const crumbs = [{ href: prefix || '/', label: t.home }];
  if (!service) {
    if (locale === 'pt' || locale === 'en' || locale === 'es') crumbs.push({ href: LIBRARY_PATH[locale], label: 'Garabandal' });
    if (theme) crumbs.push({ href: `${prefix}/${CATEGORIES[theme][locale].slug}`, label: CATEGORIES[theme][locale].label });
    else if (kind === 'post') crumbs.push({ href: `${prefix}/l`, label: t.articles });
  }

  return (
    <header data-article-opening className="relative isolate z-10 bg-[#0a0b0d] font-sans text-white">
      <LibraryScene cover={cover} light="66% 0%" shade="deep" narrow={small ? 'small' : false} melt="down" phone="above-title" priority className="h-full" />
      <div className={cn('flex min-h-[35rem] flex-col justify-end pb-16 pt-[calc(15rem+env(safe-area-inset-top,0px))] lg:min-h-[38rem] lg:pb-20 lg:pt-32', GUTTER)}>
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 text-base text-white/80 [text-shadow:0_1px_10px_rgb(0_0_0/0.6)]">
          {crumbs.map((crumb, index) => (
            <span key={crumb.href} className="flex items-center gap-x-2">
              {index > 0 && <span aria-hidden="true" className="text-white/45">/</span>}
              <Link href={crumb.href} className="flex h-11 items-center underline-offset-4 outline-none hover:text-white hover:underline focus-visible:underline">{crumb.label}</Link>
            </span>
          ))}
        </nav>
        <h1 className={cn(
          'mt-1 max-w-[46rem] font-semibold tracking-[-0.035em] text-balance [overflow-wrap:anywhere] [text-shadow:0_2px_24px_rgb(0_0_0/0.45)]',
          title.length > 60 ? 'text-[1.75rem] leading-[1.12] lg:text-[2.75rem] lg:leading-[1.08]' : 'text-[2.375rem] leading-[1.04] lg:text-[4rem] lg:leading-[1]',
        )}>{title}</h1>
        {/* Há resumos antigos com uma só palavra («contatos»): não acrescentam nada. */}
        {intro.includes(' ') && intro !== clean(title) && (
          <p className="mt-4 max-w-[38rem] text-lg leading-[1.5] text-white/85 text-pretty [text-shadow:0_1px_14px_rgb(0_0_0/0.7)] lg:mt-5 lg:text-[1.25rem]">{intro}</p>
        )}
        {!service && (
          <p className="mt-4 flex flex-wrap gap-x-5 text-base text-white/70 lg:mt-5">
            {published && <time dateTime={date!}>{published.toLocaleDateString(t.date, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time>}
            <span>{t.minutes(readingMinutes(html ?? null))}</span>
          </p>
        )}
        {!preview && <ArticleActions current={locale} kind={kind} peers={peers} />}
      </div>
      {/* A folha branca do artigo começa aqui, com os cantos redondos. */}
      <span aria-hidden="true" className="absolute inset-x-0 -bottom-0.5 -z-[1] h-[1.875rem] rounded-t-[1.75rem] bg-white [main:has(.article-body--feature)_&]:bg-paper" />
    </header>
  );
}
