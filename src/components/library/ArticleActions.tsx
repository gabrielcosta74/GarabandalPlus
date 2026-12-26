'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Globe, Share2 } from 'lucide-react';
import type { ContentLocale, TranslationPeer } from '../../lib/content/queries';
import { trackSiteEvent } from '../../lib/site-tracker';
import { cn } from '../../lib/utils';

const LANGUAGES: [ContentLocale, string][] = [['pt', 'Português'], ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['it', 'Italiano']];

const COPY: Record<ContentLocale, { language: string; share: string }> = {
  pt: { language: 'Mudar idioma', share: 'Partilhar' },
  en: { language: 'Change language', share: 'Share' },
  es: { language: 'Cambiar idioma', share: 'Compartir' },
  fr: { language: 'Changer de langue', share: 'Partager' },
  it: { language: 'Cambia lingua', share: 'Condividi' },
};

/** O botão de partilha do topo pede à `ShareBar` que abra: é lá que está a partilha. */
export const SHARE_EVENT = 'article:share';

const PILL = 'flex h-12 cursor-pointer select-none items-center gap-2 rounded-full border border-white/25 bg-white/[0.08] px-5 text-white outline-none backdrop-blur-md transition-colors hover:bg-white/[0.16] focus-visible:ring-2 focus-visible:ring-white';

export function ArticleActions({ current, kind, peers }: { current: ContentLocale; kind: 'page' | 'post'; peers: TranslationPeer[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const t = COPY[current];
  const slugs = new Map(peers.map((peer) => [peer.locale, peer.slug]));
  const options = LANGUAGES.filter(([locale]) => locale === current || slugs.has(locale));

  useEffect(() => {
    const close = (event: Event) => {
      const element = menu.current;
      if (!element?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Escape') return;
        element.querySelector('summary')?.focus();
      } else if (element.contains(event.target as Node)) return;
      element.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 lg:mt-7">
      {options.length > 1 && (
        // `details`: abre mesmo antes de a página acabar de carregar, e as traduções ficam sempre no HTML.
        <details ref={menu} className="group relative">
          <summary aria-label={`${t.language}: ${LANGUAGES.find(([locale]) => locale === current)![1]}`} className={cn(PILL, 'list-none [&::-webkit-details-marker]:hidden')}>
            <Globe size={19} aria-hidden="true" />
            <span className="text-base font-medium">{LANGUAGES.find(([locale]) => locale === current)![1]}</span>
            <ChevronDown size={18} aria-hidden="true" className="-mr-1 text-white/70 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <ul className="absolute left-0 z-20 w-60 max-lg:bottom-full max-lg:mb-2 lg:top-full lg:mt-2 rounded-2xl border border-white/10 bg-[#17191e] p-1.5 shadow-[0_24px_60px_rgb(0_0_0/0.5)]">
            {options.map(([locale, label]) => {
              const item = 'flex h-12 items-center justify-between rounded-xl px-4 text-base outline-none';
              return (
                <li key={locale}>
                  {locale === current ? (
                    <span aria-current="page" lang={locale} className={cn(item, 'font-semibold text-white')}>{label}<Check size={19} aria-hidden="true" /></span>
                  ) : (
                    <Link
                      href={`${locale === 'pt' ? '' : `/${locale}`}${kind === 'post' ? '/l' : ''}/${slugs.get(locale)}`}
                      hrefLang={locale}
                      lang={locale}
                      onClick={() => trackSiteEvent('library_clicked', { area: 'article_language', target: locale })}
                      className={cn(item, 'text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10')}
                    >{label}</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <button type="button" onClick={() => window.dispatchEvent(new Event(SHARE_EVENT))} className={PILL}>
        <Share2 size={18} aria-hidden="true" />
        <span className="text-base font-medium">{t.share}</span>
      </button>
    </div>
  );
}
