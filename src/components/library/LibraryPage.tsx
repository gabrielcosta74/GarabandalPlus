import { CATEGORIES, localePrefix } from '../../lib/cms/categories';
import { APP_URL } from '../../lib/config';
import { breadcrumbJsonLd, jsonLdScript } from '../../lib/content/content-seo';
import { getLibraryHome } from '../../lib/library/data';
import { LIBRARY_PATH, ROW_SCENES, THEME_PHOTOS, localSlug, type LibraryLocale } from '../../lib/library/curation';
import { cn } from '../../lib/utils';
import { GUTTER, LibraryCard, LibraryFeature, LibraryRow } from './LibraryCards';
import { LibraryMembers } from './LibraryMembers';
import { LibraryRail } from './LibraryRail';
import { LibraryScene } from './LibraryScene';
import { LibrarySearch } from './LibrarySearch';
import { LibraryThemes } from './LibraryThemes';

export const LIBRARY_META = {
  es: { title: 'Garabandal por temas | Historia, mensajes y testimonios', description: 'Explora la historia de las apariciones de Garabandal, los dos mensajes, las profecías y los testimonios. Busca por tema, persona o lugar.' },
  pt: { title: 'Ler sobre Garabandal: artigos por tema', description: 'Artigos sobre Garabandal para ler por tema: história, mensagens, profecias, testemunhos e ensinamentos. Saiba por onde começar e pesquise em todos.' },
  en: { title: 'Read about Garabandal: articles by theme', description: 'Articles about Garabandal to read by theme: history, messages, prophecies, testimonies and teachings. See where to start, or search them all.' },
};

const COPY = {
  es: {
    heading: 'Lecturas sobre Garabandal', themes: 'Temas', start: 'Por dónde empezar', most: 'Lo más leído', home: 'Inicio',
    heroTitle: 'La historia de las apariciones de Garabandal', heroText: 'Cuatro niñas, un pueblo de Cantabria y los mensajes de la Virgen del Carmen.', heroCta: 'Empezar a leer',
    rail: { all: 'Ver todo', previous: 'Anteriores', next: 'Siguientes' },
  },
  pt: {
    heading: 'Ler sobre Garabandal', themes: 'Temas', start: 'Por onde começar', most: 'Mais lidos', home: 'Início',
    heroTitle: 'A história das aparições de Garabandal', heroText: 'Quatro meninas, uma aldeia de Espanha e as mensagens de Nossa Senhora.', heroCta: 'Começar a ler',
    rail: { all: 'Ver todos', previous: 'Anteriores', next: 'Seguintes' },
  },
  en: {
    heading: 'Read about Garabandal', themes: 'Themes', start: 'Where to start', most: 'Most read', home: 'Home',
    heroTitle: 'The story of the Garabandal apparitions', heroText: 'Four girls, a village in Spain and the messages of Our Lady.', heroCta: 'Start reading',
    rail: { all: 'See all', previous: 'Previous', next: 'Next' },
  },
};

const HERO = 'a-historia-de-garabandal';
const HERO_PHOTO = { src: THEME_PHOTOS.historia.src, focus: '32% 30%' };

/** Entrada da parte «Garabandal»: /garabandal e /en/garabandal. */
export async function LibraryPage({ locale }: { locale: LibraryLocale }) {
  const t = COPY[locale];
  const prefix = localePrefix(locale);
  const { start, mostRead, rows } = await getLibraryHome(locale);
  const url = `${APP_URL}${LIBRARY_PATH[locale]}`;

  const jsonLd = [
    {
      '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': `${url}#webpage`, url,
      name: t.heading, description: LIBRARY_META[locale].description, inLanguage: locale === 'es' ? 'es-ES' : locale,
      isPartOf: { '@id': `${APP_URL}/#website` },
    },
    breadcrumbJsonLd([{ name: t.home, path: prefix || '/' }, { name: t.heading }]),
  ];

  return (
    <main className="home-page relative isolate bg-[#0a0b0d] pt-[calc(3.5rem+env(safe-area-inset-top,0px))] font-sans text-white lg:pt-24 [body:has([data-payment-banner])_&]:pt-[calc(9.5rem+env(safe-area-inset-top,0px))] lg:[body:has([data-payment-banner])_&]:pt-44">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(...jsonLd) }} />
      <LibrarySearch
        locale={locale}
        gutter={GUTTER}
        heading={t.heading}
        suggested={
          <div className="grid lg:max-w-5xl lg:grid-cols-2 lg:gap-x-10">
            {mostRead.map((item) => <LibraryRow key={item.key} item={item} area="search_most_read" locale={locale} />)}
          </div>
        }
      >
        <LibraryScene cover={HERO_PHOTO} melt="down" light="38% 0%" phone="below-search" priority className="h-[41rem] lg:h-[50rem]" />
        <div className={GUTTER}>
          <LibraryFeature href={`${prefix}/${localSlug(HERO, locale)}`} title={t.heroTitle} text={t.heroText} cta={t.heroCta} area="hero" hero />
        </div>

        <LibraryThemes label={t.themes} locale={locale} className="pt-9 lg:pt-14" />

        {start.length > 0 && (
          <section aria-labelledby="comecar" className={cn('pt-11 lg:pt-16', GUTTER)}>
            <h2 id="comecar" className="mb-2 text-2xl font-semibold leading-tight tracking-[-0.025em] lg:mb-4 lg:text-[1.875rem]">{t.start}</h2>
            <ol className="grid lg:grid-cols-3 lg:gap-x-10 lg:gap-y-2">
              {start.map((item) => <li key={item.key}><LibraryRow item={item} area="start" locale={locale} /></li>)}
            </ol>
          </section>
        )}

        {mostRead.length > 0 && (
          <LibraryRail id="most_read" title={t.most} gutter={GUTTER} labels={t.rail}>
            {mostRead.map((item) => <LibraryCard key={item.key} item={item} area="most_read" locale={locale} />)}
          </LibraryRail>
        )}

        {rows.map((row) => {
          const scene = ROW_SCENES[row.id];
          return (
            <div key={row.id} className={cn('relative isolate', scene && 'mt-6 lg:mt-10')}>
              {scene && <LibraryScene cover={scene.cover} melt="row" light={scene.light} shade={scene.shade} className="h-[33rem] lg:h-[46rem]" />}
              {row.id === 'season' && <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(70%_55%_at_72%_52%,rgb(66_96_168/0.42),transparent),radial-gradient(50%_45%_at_12%_60%,rgb(66_96_168/0.16),transparent)]" />}
              <LibraryRail id={row.id} title={row.title} gutter={GUTTER} allHref={row.theme ? `${prefix}/${CATEGORIES[row.theme][locale].slug}` : undefined} labels={t.rail} scene={!!scene}>
                {row.items.map((item) => <LibraryCard key={item.key} item={item} area={row.id} locale={locale} />)}
              </LibraryRail>
            </div>
          );
        })}

        <LibraryMembers locale={locale} />
      </LibrarySearch>
    </main>
  );
}
