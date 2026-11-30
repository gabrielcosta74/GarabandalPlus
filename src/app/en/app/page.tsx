import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import AppLanding from '../../../components/promo/AppLanding';
import { resolveAppEntry } from '../../../lib/app-entry';
import { APP_URL } from '../../../lib/config';

// See src/app/app/page.tsx: same short link, English copy.
export const dynamic = 'force-dynamic';

const baseMetadata: Metadata = {
  title: 'Garabandal+: the Garabandal Apostolate app',
  description: 'Prayers, novenas, the daily liturgy and a community of prayer. Download the Garabandal+ app on the App Store or Google Play.',
  openGraph: {
    type: 'website',
    url: `${APP_URL}/en/app`,
    title: 'Garabandal+',
    description: 'Prayers, novenas, the daily liturgy and a community of prayer.',
    images: [{ url: `${APP_URL}/images/app-share-card.png`, width: 1200, height: 630, alt: 'Garabandal+ app icon' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Garabandal+',
    description: 'Prayers, novenas, the daily liturgy and a community of prayer.',
    images: [`${APP_URL}/images/app-share-card.png`],
  },
  alternates: {
    canonical: `${APP_URL}/en/app`,
    languages: { 'pt-BR': `${APP_URL}/app`, 'pt-PT': `${APP_URL}/app`, en: `${APP_URL}/en/app` },
  },
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ src?: string | string[] }> }): Promise<Metadata> {
  const { src } = await searchParams;
  if (src !== 'word_game') return baseMetadata;
  const description = 'Find the Catholic word of the day in six tries. Play for free in Garabandal+.';
  const image = `${APP_URL}/images/word-game-share-card-en.png`;
  return {
    ...baseMetadata,
    title: 'Word Game · Garabandal+',
    description,
    openGraph: {
      type: 'website', url: `${APP_URL}/en/app?src=word_game`, title: 'Word Game · Garabandal+',
      description, images: [{ url: image, width: 1200, height: 630, alt: 'Word Game in Garabandal+' }],
    },
    twitter: { card: 'summary_large_image', title: 'Word Game · Garabandal+', description, images: [image] },
  };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ src?: string | string[] }> }) {
  const { src } = await searchParams;
  const { links, platform } = await resolveAppEntry('en', src);
  if (platform === 'ios') redirect(links.appStore);
  if (platform === 'android') redirect(links.googlePlay);
  return <AppLanding locale="en" links={links} />;
}
