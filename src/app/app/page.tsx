import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import AppLanding from '../../components/promo/AppLanding';
import { resolveAppEntry } from '../../lib/app-entry';
import { APP_URL } from '../../lib/config';

// Short link for emails, WhatsApp, Instagram, print and the QR code. Phones go
// straight to their store; everything else (desktop, crawlers) sees the landing
// page. Reading request headers makes this route dynamic, which is intended.
export const dynamic = 'force-dynamic';

const baseMetadata: Metadata = {
  title: 'Garabandal+: a app do Apostolado de Garabandal',
  description: 'Orações, novenas, liturgia do dia e comunidade de oração. Descarregue a app Garabandal+ na App Store ou no Google Play.',
  openGraph: {
    type: 'website',
    url: `${APP_URL}/app`,
    title: 'Garabandal+',
    description: 'Orações, novenas, liturgia do dia e comunidade de oração.',
    images: [{ url: `${APP_URL}/images/app-share-card.png`, width: 1200, height: 630, alt: 'Ícone da app Garabandal+' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Garabandal+',
    description: 'Orações, novenas, liturgia do dia e comunidade de oração.',
    images: [`${APP_URL}/images/app-share-card.png`],
  },
  alternates: {
    canonical: `${APP_URL}/app`,
    languages: { 'pt-BR': `${APP_URL}/app`, 'pt-PT': `${APP_URL}/app`, en: `${APP_URL}/en/app` },
  },
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ src?: string | string[] }> }): Promise<Metadata> {
  const { src } = await searchParams;
  if (src !== 'word_game') return baseMetadata;
  const description = 'Descubra a palavra católica do dia em seis tentativas. Jogue gratuitamente no Garabandal+.';
  const image = `${APP_URL}/images/word-game-share-card.png`;
  return {
    ...baseMetadata,
    title: 'Jogo da Palavra · Garabandal+',
    description,
    openGraph: {
      type: 'website', url: `${APP_URL}/app?src=word_game`, title: 'Jogo da Palavra · Garabandal+',
      description, images: [{ url: image, width: 1200, height: 630, alt: 'Jogo da Palavra no Garabandal+' }],
    },
    twitter: { card: 'summary_large_image', title: 'Jogo da Palavra · Garabandal+', description, images: [image] },
  };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ src?: string | string[]; p?: string | string[] }> }) {
  const { src, p } = await searchParams;
  // QR das paróquias gerados pela app 1.1.7/1.1.8: passam à página do convite.
  const parishCode = (Array.isArray(p) ? p[0] : p)?.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (parishCode && /^[A-Z2-9]{6}$/.test(parishCode)) redirect(`/p/${parishCode}`);
  const { links, platform } = await resolveAppEntry('pt', src);
  if (platform === 'ios') redirect(links.appStore);
  if (platform === 'android') redirect(links.googlePlay);
  return <AppLanding locale="pt" links={links} />;
}
