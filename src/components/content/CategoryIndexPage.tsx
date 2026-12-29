import Link from 'next/link';
import { CATEGORIES, localePrefix, type CategoryKey, type PublicLocale } from '../../lib/cms/categories';
import {
  cmsListPublishedByCategory,
  type NavItem,
} from '../../lib/cms/queries';
import { isSensitiveSlug } from '../../lib/cms/sensitive';
import { PUBLISHED_ONLY } from '../../lib/content/preview';
import { getThemeOrder, getThemeRows, clean } from '../../lib/library/data';
import { LIBRARY_PATH, THEME_SCENES } from '../../lib/library/curation';
import { cn } from '../../lib/utils';
import { GUTTER, LibraryCard, LibraryWideCard, minutesLabel } from '../library/LibraryCards';
import { LibraryRail } from '../library/LibraryRail';
import { LibraryScene } from '../library/LibraryScene';
import { LibraryThemes } from '../library/LibraryThemes';
import { CategoryBrowser, type BrowseItem } from './CategoryBrowser';

/**
 * Shared category landing page used by /historia, /ensinamentos, /mensagens,
 * /testemunhos, /profecias, /noticias and their EN counterparts.
 *
 * Escura e com fotografia, como a entrada /garabandal. Estrutura:
 *   1. Topo: fotografia do tema, caminho, título e introdução
 *   2. Recomendados: três artigos, primeiro os escolhidos no painel
 *   3. Filas por assunto (só PT e EN, onde há escolha editorial)
 *   4. Todos os artigos: lista com pesquisa e filtros
 *   5. Sobre o tema e os outros temas
 */
type Props = {
  category: CategoryKey;
  locale: PublicLocale;
};

// Unique, factual descriptive prose per category. Gives the landing pages real
// editorial depth (vs. a thin list of links) and topical relevance for queries
// like "história de garabandal" / "mensagens de garabandal". Kept conservative
// and consistent with the category intros above.
// PT and EN carry hand-written editorial prose. The other locales fall back to
// the category `intro` from categories.ts rather than shipping a machine
// translation of these paragraphs — see `overviewFor` below.
const OVERVIEW: Record<CategoryKey, Partial<Record<PublicLocale, string[]>>> = {
  historia: {
    pt: [
      'As aparições de Garabandal decorreram entre 1961 e 1965, na pequena aldeia de San Sebastián de Garabandal, no norte de Espanha. Quatro meninas — Conchita González, Jacinta González, Mari Loli Mazón e Mari Cruz González — afirmaram ver primeiro o Arcanjo São Miguel e, depois, Nossa Senhora do Carmo, em mais de duas mil aparições.',
      'Nesta secção reúne-se a cronologia dos acontecimentos, o relato dos êxtases e das marchas extáticas, o testemunho das videntes e dos sacerdotes que os acompanharam, e a posição da Igreja sobre Garabandal ao longo das décadas.',
    ],
    en: [
      'The Garabandal apparitions took place between 1961 and 1965 in the small village of San Sebastián de Garabandal, in northern Spain. Four girls — Conchita González, Jacinta González, Mari Loli Mazón and Mari Cruz González — reported seeing first Saint Michael the Archangel and then Our Lady of Mount Carmel, in more than two thousand apparitions.',
      'This section gathers the chronology of events, the accounts of the ecstasies and ecstatic marches, the testimony of the seers and the priests who accompanied them, and the position of the Church on Garabandal across the decades.',
    ],
  },
  ensinamentos: {
    pt: [
      'A mensagem de Garabandal não acrescenta nada à fé católica: chama-nos de volta ao essencial — a oração, os sacramentos, a devoção a Nossa Senhora e o seguimento sincero do Evangelho.',
      'Nesta secção reúnem-se reflexões e meditações que partem da experiência de Garabandal para iluminar a vida cristã de hoje, à luz daquilo que Nossa Senhora pediu nas suas mensagens.',
    ],
    en: [
      'The message of Garabandal adds nothing to the Catholic faith: it calls us back to the essentials — prayer, the sacraments, devotion to Our Lady, and the sincere following of the Gospel.',
      'This section gathers reflections and meditations that draw on the Garabandal experience to illuminate Christian life today, in the light of what Our Lady asked in her messages.',
    ],
  },
  mensagens: {
    pt: [
      'Em Garabandal, Nossa Senhora deixou duas mensagens públicas. A primeira, a 18 de Outubro de 1961, apela ao sacrifício, à penitência, à visita ao Santíssimo Sacramento e à vida segundo os mandamentos. A segunda, a 18 de Junho de 1965, transmitida pelo Arcanjo São Miguel, adverte para o afastamento crescente dos sacramentos e renova o chamamento à conversão.',
      'Aqui pode ler o texto das mensagens, o seu contexto e as meditações que delas brotam — um apelo à oração, à reparação e à proximidade com a Eucaristia.',
    ],
    en: [
      'At Garabandal, Our Lady gave two public messages. The first, on 18 October 1961, calls for sacrifice, penance, visits to the Blessed Sacrament and a life according to the commandments. The second, on 18 June 1965, delivered through Saint Michael the Archangel, warns of a growing estrangement from the sacraments and renews the call to conversion.',
      'Here you can read the text of the messages, their context, and the meditations that flow from them — a call to prayer, reparation and closeness to the Eucharist.',
    ],
  },
  testemunhos: {
    pt: [
      'Ao longo de mais de seis décadas, sacerdotes, religiosos, peregrinos e testemunhas oculares partilharam o impacto de Garabandal nas suas vidas.',
      'Aqui reúnem-se entrevistas com as videntes, memórias de quem conheceu de perto os acontecimentos, e relatos de conversão e de fé nascidos do encontro com a Mensagem.',
    ],
    en: [
      'Across more than six decades, priests, religious, pilgrims and eyewitnesses have shared the impact of Garabandal on their lives.',
      'Here you will find interviews with the seers, memoirs of those who knew the events at first hand, and accounts of conversion and faith born from the encounter with the Message.',
    ],
  },
  profecias: {
    pt: [
      'Garabandal anuncia quatro acontecimentos futuros: o Aviso, um esclarecimento universal das consciências sentido por todos; o Grande Milagre, prometido em San Sebastián de Garabandal e a anunciar com antecedência por Conchita; o Castigo, condicional e dependente da resposta da humanidade; e um sinal permanente que ficará no local do Milagre.',
      'Estas páginas reúnem o que as videntes relataram sobre cada um destes acontecimentos, sempre na fidelidade ao discernimento da Igreja.',
    ],
    en: [
      'Garabandal announces four future events: the Warning, a universal illumination of consciences felt by all; the Great Miracle, promised at San Sebastián de Garabandal and to be announced in advance by Conchita; the Chastisement, conditional and dependent on humanity\'s response; and a permanent sign that will remain at the site of the Miracle.',
      'These pages gather what the seers related about each of these events, always in fidelity to the discernment of the Church.',
    ],
  },
  noticias: {
    pt: [
      'Atualidade do Apostolado de Garabandal: eventos, peregrinações, lançamentos e comunicados.',
      'Acompanhe aqui as novidades da missão e consulte o arquivo de notícias publicadas ao longo dos anos.',
    ],
    en: [
      'News from the Apostolate of Garabandal: events, pilgrimages, releases and announcements.',
      'Follow the latest from the mission here and browse the archive of stories published over the years.',
    ],
  },
};

const CATEGORY_KEYS = new Set<string>(Object.keys(CATEGORIES));

const T = {
  pt: {
    featured: 'Recomendados para ler',
    all: 'Todos os artigos',
    emptyTitle: 'Conteúdo a chegar em breve',
    emptyDesc: 'Estamos a preparar os artigos desta secção. Entretanto, explore as outras áreas da Mensagem.',
    home: 'Início',
    exploreHeading: 'Outros temas',
    about: 'Sobre esta secção',
    previous: 'Anteriores',
    next: 'Seguintes',
    heading: (l: string) => `${l} de Garabandal`,
  },
  en: {
    featured: 'Recommended reads',
    all: 'All articles',
    emptyTitle: 'Content coming soon',
    emptyDesc: 'We are preparing the articles for this section. In the meantime, explore the other areas of the Message.',
    home: 'Home',
    exploreHeading: 'Other themes',
    about: 'About this section',
    previous: 'Previous',
    next: 'Next',
    heading: (l: string) => `Garabandal ${l}`,
  },
  es: {
    featured: 'Lecturas recomendadas',
    all: 'Todos los artículos',
    emptyTitle: 'Contenido próximamente',
    emptyDesc: 'Estamos preparando los artículos de esta sección. Mientras tanto, explore las demás áreas del Mensaje.',
    home: 'Inicio',
    exploreHeading: 'Otros temas',
    about: 'Sobre esta sección',
    previous: 'Anteriores',
    next: 'Siguientes',
    heading: (l: string) => `${l} de Garabandal`,
  },
  fr: {
    featured: 'Lectures recommandées',
    all: 'Tous les articles',
    emptyTitle: 'Contenu à venir',
    emptyDesc: 'Nous préparons les articles de cette section. En attendant, explorez les autres domaines du Message.',
    home: 'Accueil',
    exploreHeading: 'Autres thèmes',
    about: 'À propos de cette section',
    previous: 'Précédents',
    next: 'Suivants',
    heading: (l: string) => `${l} de Garabandal`,
  },
  it: {
    featured: 'Letture consigliate',
    all: 'Tutti gli articoli',
    emptyTitle: 'Contenuti in arrivo',
    emptyDesc: 'Stiamo preparando gli articoli di questa sezione. Nel frattempo, esplori le altre aree del Messaggio.',
    home: 'Home',
    exploreHeading: 'Altri temi',
    about: 'Su questa sezione',
    previous: 'Precedenti',
    next: 'Successivi',
    heading: (l: string) => `${l} di Garabandal`,
  },
};

/** Editorial prose for the category. Locales without hand-written paragraphs
 *  show only the category intro, which the header already renders. */
function overviewFor(category: CategoryKey, locale: PublicLocale): string[] {
  return OVERVIEW[category][locale] ?? [];
}

const DATE_LOCALE: Record<PublicLocale, string> = {
  pt: 'pt-PT',
  en: 'en-GB',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
};

function formatDate(iso: string, locale: PublicLocale) {
  return new Intl.DateTimeFormat(DATE_LOCALE[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

function articleHref(item: NavItem, locale: PublicLocale) {
  const prefix = localePrefix(locale);
  return item.type === 'page' ? `${prefix}/${item.slug}` : `${prefix}/l/${item.slug}`;
}

function toBrowseItem(item: NavItem, locale: PublicLocale): BrowseItem {
  const withTags = item as NavItem & { tags?: string[] };
  const date = item.published_at ?? item.updated_at;
  return {
    id: item.id,
    title: clean(item.title),
    href: articleHref(item, locale),
    cover: item.cover_image_url ?? item.og_image_url ?? null,
    excerpt: clean(item.meta_description ?? item.excerpt) || null,
    date,
    dateLabel: formatDate(date, locale),
    tags: Array.isArray(withTags.tags) ? withTags.tags : [],
  };
}

export async function CategoryIndexPage({ category, locale }: Props) {
  const cfg = CATEGORIES[category];
  const meta = cfg[locale];
  const t = T[locale];

  const all = await cmsListPublishedByCategory(category, locale, 1, 200, PUBLISHED_ONLY);
  // Uma página antiga com o mesmo endereço do tema apontaria para si própria.
  const allItems = all.items.filter((item) => item.type !== 'page' || item.slug !== meta.slug);
  const editorial = locale === 'pt' || locale === 'en' || locale === 'es' ? locale : null;
  const order = editorial && await getThemeOrder(category, editorial);

  // "Recomendados para ler" = the essential, cornerstone content of the category.
  // Priority: editor-curated items (featured_in_nav, e.g. "A História de Garabandal")
  // come first, then the ones chosen in curation.ts, then pages, then recent posts.
  // Nas notícias só aparece o que foi escolhido no painel: o resto são avisos antigos.
  const byRecency = (a: NavItem, b: NavItem) =>
    (b.published_at ?? b.updated_at).localeCompare(a.published_at ?? a.updated_at);
  const rank = (i: NavItem) => (i.featured_in_nav ? 0 : order?.has(i.id) ? 1 : i.type === 'page' ? 2 : 3);
  const place = (i: NavItem) => (i.featured_in_nav ? 0 : order?.get(i.id) ?? 0);
  const recommendedSource = allItems.filter((i) => i.featured_in_nav || (category !== 'noticias' && !isSensitiveSlug(i.slug))).sort(
    (a, b) => rank(a) - rank(b) || place(a) - place(b) || a.nav_sort_order - b.nav_sort_order || byRecency(a, b),
  );
  const recommendedItems = recommendedSource.slice(0, 3).map((i) => toBrowseItem(i, locale));

  const browseItems = allItems.map((i) => toBrowseItem(i, locale));
  const isEmpty = browseItems.length === 0;

  // Derive subtopic chips from post tags, excluding the primary category keys.
  const tagCounts = new Map<string, number>();
  for (const it of browseItems) {
    for (const tag of it.tags) {
      if (CATEGORY_KEYS.has(tag)) continue;
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const availableTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([tag]) => tag);

  // Capas e filas escolhidas à mão em português, inglês e espanhol.
  const curated = editorial && await getThemeRows(category, editorial, recommendedItems.map((item) => item.id));
  const scene = THEME_SCENES[category];
  const labels = { all: t.all, previous: t.previous, next: t.next };
  const overview = overviewFor(category, locale);

  return (
    <main className="home-page relative isolate min-h-screen overflow-x-clip bg-[#0a0b0d] pb-16 font-sans text-white lg:pb-24">
      <LibraryScene cover={scene.cover} light={scene.light} shade={scene.shade} narrow={scene.narrow} melt="down" phone="above-title" priority className="h-[39rem] lg:h-[44rem]" />

      <header className={cn('flex min-h-[35rem] flex-col justify-end pt-[calc(4.5rem+env(safe-area-inset-top,0px))] lg:min-h-[37rem] [body:has([data-payment-banner])_&]:pt-[calc(10.5rem+env(safe-area-inset-top,0px))]', GUTTER)}>
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 text-base text-white/80 [text-shadow:0_1px_10px_rgb(0_0_0/0.6)]">
          <Link href={localePrefix(locale) || '/'} className="flex h-11 items-center underline-offset-4 hover:text-white hover:underline">{t.home}</Link>
          <span aria-hidden="true" className="text-white/45">/</span>
          {editorial && (
            <>
              <Link href={LIBRARY_PATH[editorial]} className="flex h-11 items-center underline-offset-4 hover:text-white hover:underline">Garabandal</Link>
              <span aria-hidden="true" className="text-white/45">/</span>
            </>
          )}
          <span aria-current="page" className="text-white">{meta.label}</span>
        </nav>
        <h1 className="mt-1 max-w-[42rem] text-[2.5rem] font-semibold leading-[1.02] tracking-[-0.035em] text-balance [text-shadow:0_2px_24px_rgb(0_0_0/0.45)] lg:text-[4rem] lg:leading-[1]">{t.heading(meta.label)}</h1>
        <p className="mt-4 max-w-[36rem] text-[17px] leading-relaxed text-white/90 text-pretty [text-shadow:0_1px_12px_rgb(0_0_0/0.7)] lg:mt-6 lg:text-xl lg:leading-relaxed">{meta.intro}</p>
      </header>

      {recommendedItems.length > 0 && (
        <LibraryRail id="recomendados" title={t.featured} gutter={GUTTER} labels={labels}>
          {recommendedItems.map((item) => {
            const card = curated?.featured.get(item.id);
            return (
              <LibraryWideCard
                key={item.id}
                href={item.href}
                title={item.title}
                note={card && editorial ? minutesLabel(card.minutes, editorial) : null}
                cover={card?.cover ?? (item.cover ? { src: item.cover, focus: '50% 30%' } : null)}
                area="theme_featured"
              />
            );
          })}
        </LibraryRail>
      )}

      {editorial && curated?.rows.map((row, index) => (
        <LibraryRail key={row.title} id={`grupo-${index}`} title={row.title} gutter={GUTTER} labels={labels}>
          {row.items.map((item) => <LibraryCard key={item.key} item={item} area={`theme_${category}`} locale={editorial} />)}
        </LibraryRail>
      ))}

      {browseItems.length > 0 && (
        <section aria-labelledby="todos" className={cn('pt-14 lg:pt-20', GUTTER)}>
          <h2 id="todos" className="mb-5 text-2xl font-semibold leading-tight tracking-[-0.025em] lg:mb-7 lg:text-[1.875rem]">{t.all}</h2>
          <CategoryBrowser items={browseItems} tags={availableTags} locale={locale} showDates={category === 'noticias'} />
        </section>
      )}

      {isEmpty && (
        <section className={cn('pt-6', GUTTER)}>
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">{t.emptyTitle}</h2>
          <p className="mt-2 max-w-xl text-[17px] leading-relaxed text-white/75">{t.emptyDesc}</p>
        </section>
      )}

      {overview.length > 0 && (
        <section aria-labelledby="sobre" className={cn('pt-16 lg:pt-24', GUTTER)}>
          <h2 id="sobre" className="text-2xl font-semibold leading-tight tracking-[-0.025em] lg:text-[1.875rem]">{t.about}</h2>
          <div className="mt-4 grid gap-4 text-[17px] leading-relaxed text-white/80 lg:mt-6 lg:grid-cols-2 lg:gap-12 lg:text-lg lg:leading-relaxed">
            {overview.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
        </section>
      )}

      <section className="pt-14 lg:pt-20">
        <h2 className={cn('mb-4 text-2xl font-semibold leading-tight tracking-[-0.025em] lg:mb-6 lg:text-[1.875rem]', GUTTER)}>{t.exploreHeading}</h2>
        <LibraryThemes label={t.exploreHeading} locale={locale} except={category} />
      </section>
    </main>
  );
}
