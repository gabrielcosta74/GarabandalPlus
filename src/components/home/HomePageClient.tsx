import type { SiteLanguage } from '../../i18n';
import type { ComponentProps } from 'react';
import type { DonationMeta } from '../../lib/donations';
import type { LibraryCardItem } from '../../lib/library/data';
import type { YouTubeVideo } from '../../lib/youtube';
import Hero from './Hero';
import HomeApp from './HomeApp';
import HomeBooks from './HomeBooks';
import HomeGarabandal from './HomeGarabandal';
import HomeLinks from './HomeLinks';
import HomeLives from './HomeLives';
import HomePilgrimages from './HomePilgrimages';
import HomeQuotaWarning from './HomeQuotaWarning';
import HomeQuote from './HomeQuote';
import HomeReading from './HomeReading';
import HomeTakePart from './HomeTakePart';

interface HomePageProps {
  meta: DonationMeta;
  pilgrimages: ComponentProps<typeof HomePilgrimages>['pilgrimages'];
  products: ComponentProps<typeof HomeBooks>['products'];
  reading: LibraryCardItem[];
  lives: YouTubeVideo[];
  locale: SiteLanguage;
}

/**
 * Página de início, por esta ordem: o que é Garabandal, a peregrinação em
 * destaque, o que ler, como fazer parte e o resto em pequeno. Só as filas e as
 * lives precisam de código no telemóvel.
 */
export default function HomePageClient({ meta, pilgrimages, products, reading, lives, locale }: HomePageProps) {
  return (
    <main className="home-page min-h-screen bg-white text-ink selection:bg-brand selection:text-white">
      <HomeQuotaWarning />
      <Hero locale={locale} />
      <HomeGarabandal locale={locale} />
      <HomePilgrimages pilgrimages={pilgrimages} locale={locale} />
      <HomeReading items={reading} locale={locale} />
      <HomeTakePart meta={meta} locale={locale} />
      <HomeApp locale={locale} />
      <HomeQuote locale={locale} />
      <HomeLives videos={lives} locale={locale} />
      <HomeBooks products={products} locale={locale} />
      <HomeLinks locale={locale} />
    </main>
  );
}
