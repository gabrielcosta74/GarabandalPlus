import type { Metadata } from 'next';
import { LIBRARY_META, LibraryPage } from '../../../components/library/LibraryPage';
import { LIBRARY_PATH } from '../../../lib/library/curation';
import { APP_URL } from '../../../lib/config';
import { DEFAULT_OG_IMAGE, SITE_NAME } from '../../../lib/seo';

export const revalidate = 600;

const { title, description } = LIBRARY_META.en;
const url = `${APP_URL}${LIBRARY_PATH.en}`;

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: url,
    languages: {
      'x-default': `${APP_URL}${LIBRARY_PATH.pt}`,
      'pt-BR': `${APP_URL}${LIBRARY_PATH.pt}`,
      'pt-PT': `${APP_URL}${LIBRARY_PATH.pt}`,
      en: `${APP_URL}${LIBRARY_PATH.en}`,
      es: `${APP_URL}${LIBRARY_PATH.es}`,
    },
  },
  openGraph: { title, description, url, type: 'website', locale: 'en_US', siteName: SITE_NAME, images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: SITE_NAME }] },
  twitter: { card: 'summary_large_image', title, description, images: [DEFAULT_OG_IMAGE] },
};

export default function EnGarabandalPage() {
  return <LibraryPage locale="en" />;
}
