import { siteTranslations, type SiteLanguage } from '../../i18n';
import { CATEGORIES, categoryHref, localePrefix } from '../cms/categories';
import { getPublicLocaleFromPathname } from '../locale-routing';

const about = { pt: '/apostolado-garabandal', en: '/en/our-apostolate', es: '/es/apostolado-garabandal' };

export function localeSwitchHref(pathname: string, to: SiteLanguage) {
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const from = getPublicLocaleFromPathname(path);
  const home = siteTranslations[to].urls.home;
  if (from === to) return path;
  if (path === (localePrefix(from) || '/')) return home;
  if (path === localePrefix(from) + '/l') return localePrefix(to) + '/l';
  for (const key of Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]) {
    if (path === categoryHref(key, from)) return categoryHref(key, to);
  }
  if (Object.values(about).includes(path)) return about[to];
  const target = siteTranslations[to].urls;
  if (from === 'pt' || from === 'en' || from === 'es') {
    const source = siteTranslations[from].urls;
    for (const key of ['library', 'donations', 'becomeMember', 'store', 'pilgrimages', 'intentions', 'checkout', 'member', 'login', 'register', 'orders', 'myRegistrations', 'profile', 'memberQuota'] as const) {
      if (path === source[key]) return target[key];
    }
    if (from !== 'es' && to !== 'es') {
      for (const key of Object.keys(source) as (keyof typeof source)[]) {
        if (path === source[key]) return target[key];
      }
    }
  }

  // The server supplies published peers even when CMS slugs differ.
  const translated = typeof document === 'undefined' ? null
    : document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang^="${to}"]`)?.href;
  if (translated) {
    const peer = new URL(translated).pathname;
    if (getPublicLocaleFromPathname(peer) === to) return peer;
  }
  return home;
}
