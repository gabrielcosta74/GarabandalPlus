import { siteTranslations } from '../../i18n';
import type { Metadata } from 'next';
import { APP_URL } from '../config';
import { CATEGORIES, PUBLIC_LOCALES, categoryHref, localePrefix, type CategoryKey, type PublicLocale } from '../cms/categories';
import { DEFAULT_OG_IMAGE, SITE_NAME } from '../seo';
import { hreflangKey } from './locale-paths';

const graphLocales = { pt: 'pt_BR', en: 'en_GB', es: 'es_ES', fr: 'fr_FR', it: 'it_IT' };

function languagesFor(path: (locale: PublicLocale) => string, locales = PUBLIC_LOCALES) {
  const links: Record<string, string> = {};
  for (const locale of locales) links[hreflangKey(locale)] = APP_URL + path(locale);
  if (links['pt-BR']) {
    links['pt-PT'] = links['pt-BR'];
    links['x-default'] = links['pt-BR'];
  }
  return links;
}

export function categoryLanguages(key: CategoryKey) {
  return languagesFor((locale) => categoryHref(key, locale));
}

export function archiveLanguages(locales = PUBLIC_LOCALES) {
  return languagesFor((locale) => localePrefix(locale) + '/l', locales);
}

export function publicMetadata(locale: PublicLocale, title: string, description: string, path: string, languages?: Record<string, string>): Metadata {
  const url = APP_URL + path;
  return {
    title, description,
    alternates: { canonical: url, languages },
    openGraph: {
      type: 'website', locale: graphLocales[locale], siteName: SITE_NAME, url, title, description,
      images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: SITE_NAME }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [DEFAULT_OG_IMAGE] },
  };
}

export function categoryMetadata(key: CategoryKey, locale: PublicLocale) {
  const { label, tagline } = CATEGORIES[key][locale];
  const title = locale === 'en' ? 'Garabandal ' + label : label + (locale === 'it' ? ' di ' : ' de ') + 'Garabandal';
  return publicMetadata(locale, title, tagline, categoryHref(key, locale), categoryLanguages(key));
}

export const archiveSize = 24;
export const spanishArchivePath = (page: number) => page === 1 ? '/es/l' : '/es/l/pagina/' + page;

export function sectionLanguages(section: 'donations' | 'becomeMember' | 'store' | 'pilgrimages' | 'intentions') {
  return languagesFor((locale) => siteTranslations[locale as keyof typeof siteTranslations].urls[section], ['pt', 'en', 'es']);
}
