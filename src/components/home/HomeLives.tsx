'use client';

import type { SiteLanguage } from '../../i18n';
import Image from 'next/image';
import { useState } from 'react';
import { Play } from 'lucide-react';
import { trackSiteEvent } from '../../lib/site-tracker';
import { cn } from '../../lib/utils';
import { YOUTUBE_CHANNEL_URL, type YouTubeVideo } from '../../lib/youtube';
import { GUTTER } from '../library/LibraryCards';
import { LibraryRail } from '../library/LibraryRail';

/** Fila de lives. Ao tocar, o vídeo começa ali mesmo e o cartão cresce. */
export default function HomeLives({ videos, locale }: { videos: YouTubeVideo[]; locale: SiteLanguage }) {
  const [playing, setPlaying] = useState<string | null>(null);
  if (!videos.length) return null;

  return (
    <div className="bg-white text-ink">
      <LibraryRail
        id="lives"
        title={locale === 'es' ? 'Directos en portugués' : 'Lives'}
        gutter={GUTTER}
        tone="light"
        guide="line"
        event="home_clicked"
        allHref={YOUTUBE_CHANNEL_URL}
        allExternal
        labels={{ all: { pt: 'Ver o canal', en: 'See the channel', es: 'Ver el canal' }[locale], previous: { pt: 'Anteriores', en: 'Previous', es: 'Anteriores' }[locale], next: { pt: 'Seguintes', en: 'Next', es: 'Siguientes' }[locale] }}
      >
        {videos.map((video) => {
          const active = playing === video.id;
          return (
            <div key={video.id} className={cn('shrink-0 snap-start', active ? 'w-[calc(100vw-2.5rem)] max-w-[46rem]' : 'w-[17rem] lg:w-[21rem]')}>
              {active ? (
                <>
                  <iframe
                    ref={(frame) => frame?.parentElement?.scrollIntoView({ block: 'nearest', inline: 'start' })}
                    src={`https://www.youtube.com/embed/${video.id}?autoplay=1&rel=0&playsinline=1`}
                    title={video.title}
                    className="aspect-video w-full rounded-2xl bg-ink"
                    allow="autoplay; encrypted-media; picture-in-picture; web-share"
                    allowFullScreen
                  />
                  <h3 className="mt-3 text-[17px] font-semibold leading-snug lg:text-lg">{video.title}</h3>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPlaying(video.id);
                    trackSiteEvent('home_clicked', { area: 'live', target: video.id });
                  }}
                  className="group block w-full rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
                >
                  <span className="relative block aspect-video overflow-hidden rounded-2xl bg-ink">
                    <Image src={video.thumbnail} alt="" fill sizes="(max-width: 1023px) 272px, 336px" className="object-cover" />
                    <span className="absolute bottom-3 left-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink"><Play size={18} fill="currentColor" aria-hidden="true" className="ml-0.5" /></span>
                  </span>
                  <h3 className="mt-3 line-clamp-3 text-[17px] font-semibold leading-snug underline-offset-4 group-hover:underline lg:text-lg">{video.title}</h3>
                </button>
              )}
            </div>
          );
        })}
      </LibraryRail>
    </div>
  );
}
